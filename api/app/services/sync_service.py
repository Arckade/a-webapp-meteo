import asyncio
import json
import logging
import math
from dataclasses import dataclass
from datetime import datetime, timezone
from time import perf_counter

import asyncpg

from .. import db
from ..config import get_settings
from ..errors import ApiError
from .open_meteo import UpstreamError, fetch_observations

logger = logging.getLogger("meteo.api.sync")

DB_ERRORS = (asyncpg.PostgresError, OSError, asyncio.TimeoutError)
CHUNK_SIZE = 500
COOLDOWN_SECONDS = 60

UPSERT_SQL = """
insert into observations
  (location_id, observed_at, temperature_c, humidity_pct, precipitation_mm, wind_kmh, weather_code, fetched_at)
values ($1, $2, $3, $4, $5, $6, $7, now())
on conflict (location_id, observed_at) do update set
  temperature_c    = excluded.temperature_c,
  humidity_pct     = excluded.humidity_pct,
  precipitation_mm = excluded.precipitation_mm,
  wind_kmh         = excluded.wind_kmh,
  weather_code     = excluded.weather_code,
  fetched_at       = now()
"""


@dataclass
class SyncSummary:
    run_id: int
    locations_total: int
    rows_upserted: int
    upstream_calls: int
    duration_ms: int


async def _get_pool() -> asyncpg.Pool:
    try:
        return await db.ensure_pool()
    except Exception as exc:
        raise ApiError(503, "db_unavailable", "database non raggiungibile") from exc


async def _check_cooldown(pool: asyncpg.Pool) -> None:
    try:
        async with pool.acquire() as conn:
            recent = await conn.fetchrow(
                """
                select id, started_at
                from sync_runs
                where status in ('running', 'ok')
                  and started_at > now() - interval '60 seconds'
                order by started_at desc
                limit 1
                """
            )
    except DB_ERRORS as exc:
        raise ApiError(503, "db_unavailable", "database non raggiungibile") from exc

    if recent is None:
        return

    elapsed = (datetime.now(timezone.utc) - recent["started_at"]).total_seconds()
    retry_after = max(1, math.ceil(COOLDOWN_SECONDS - elapsed))
    raise ApiError(
        429,
        "sync_cooldown",
        "sync già eseguita di recente",
        {"retry_after_s": retry_after},
        headers={"Retry-After": str(retry_after)},
    )


async def _load_locations(pool: asyncpg.Pool, slugs: list[str] | None) -> list[dict]:
    try:
        async with pool.acquire() as conn:
            if not slugs:
                rows = await conn.fetch(
                    "select id, slug, name, lat, lon from locations order by id"
                )
                return [dict(row) for row in rows]

            unique = list(dict.fromkeys(slug.strip() for slug in slugs if slug.strip()))
            if not unique:
                rows = await conn.fetch(
                    "select id, slug, name, lat, lon from locations order by id"
                )
                return [dict(row) for row in rows]

            rows = await conn.fetch(
                """
                select id, slug, name, lat, lon
                from locations
                where slug = any($1::text[])
                order by id
                """,
                unique,
            )
            if len(rows) != len(unique):
                known = {row["slug"] for row in rows}
                raise ApiError(
                    422,
                    "invalid_filter",
                    "slug sconosciuto",
                    {"slugs": sorted(set(unique) - known)},
                )
            return [dict(row) for row in rows]
    except ApiError:
        raise
    except DB_ERRORS as exc:
        raise ApiError(503, "db_unavailable", "database non raggiungibile") from exc


async def _insert_run(pool: asyncpg.Pool, locations_total: int) -> int:
    try:
        async with pool.acquire() as conn:
            return await conn.fetchval(
                """
                insert into sync_runs (status, locations_total)
                values ('running', $1)
                returning id
                """,
                locations_total,
            )
    except DB_ERRORS as exc:
        raise ApiError(503, "db_unavailable", "database non raggiungibile") from exc


async def _finish_run(
    pool: asyncpg.Pool,
    run_id: int,
    status: str,
    rows: int,
    calls: int,
    error: str | None,
) -> None:
    try:
        async with pool.acquire() as conn:
            await conn.execute(
                """
                update sync_runs
                set finished_at = now(), status = $2, rows_upserted = $3,
                    upstream_calls = $4, error = $5
                where id = $1
                """,
                run_id,
                status,
                rows,
                calls,
                error,
            )
    except Exception:
        logger.exception(
            json.dumps(
                {
                    "level": "error",
                    "event": "sync_run_close_failed",
                    "run_id": run_id,
                }
            )
        )


async def _write_rows(pool: asyncpg.Pool, rows: list[tuple]) -> None:
    async with pool.acquire() as conn:
        async with conn.transaction():
            for start in range(0, len(rows), CHUNK_SIZE):
                await conn.executemany(UPSERT_SQL, rows[start : start + CHUNK_SIZE])


async def run_sync(slugs: list[str] | None = None) -> SyncSummary:
    started = perf_counter()
    settings = get_settings()
    pool = await _get_pool()

    await _check_cooldown(pool)
    locations = await _load_locations(pool, slugs)
    run_id = await _insert_run(pool, len(locations))
    logger.info(
        json.dumps(
            {
                "level": "info",
                "event": "sync_started",
                "run_id": run_id,
                "locations": len(locations),
            }
        )
    )

    try:
        rows, calls = await fetch_observations(
            locations, base_url=settings.open_meteo_base_url
        )
    except UpstreamError as exc:
        error = str(exc)[:500]
        await _finish_run(pool, run_id, "error", 0, exc.calls, error)
        logger.warning(
            json.dumps(
                {
                    "level": "warning",
                    "event": "sync",
                    "run_id": run_id,
                    "status": "error",
                    "error": error,
                    "duration_ms": int((perf_counter() - started) * 1000),
                }
            )
        )
        raise ApiError(502, exc.code, str(exc)) from exc
    except Exception as exc:
        error = str(exc)[:500]
        await _finish_run(pool, run_id, "error", 0, 0, error)
        logger.error(
            json.dumps(
                {
                    "level": "error",
                    "event": "sync",
                    "run_id": run_id,
                    "status": "error",
                    "error": error,
                }
            ),
            exc_info=exc,
        )
        raise ApiError(500, "internal", "errore interno durante la sync") from exc

    try:
        await _write_rows(pool, rows)
    except DB_ERRORS as exc:
        error = str(exc)[:500]
        await _finish_run(pool, run_id, "error", 0, calls, error)
        raise ApiError(
            503, "db_unavailable", "database non raggiungibile durante la scrittura"
        ) from exc
    except Exception as exc:
        error = str(exc)[:500]
        await _finish_run(pool, run_id, "error", 0, calls, error)
        raise ApiError(500, "internal", "scrittura sul database fallita") from exc

    duration_ms = int((perf_counter() - started) * 1000)
    await _finish_run(pool, run_id, "ok", len(rows), calls, None)
    logger.info(
        json.dumps(
            {
                "level": "info",
                "event": "sync",
                "run_id": run_id,
                "status": "ok",
                "rows": len(rows),
                "duration_ms": duration_ms,
            }
        )
    )
    return SyncSummary(
        run_id=run_id,
        locations_total=len(locations),
        rows_upserted=len(rows),
        upstream_calls=calls,
        duration_ms=duration_ms,
    )
