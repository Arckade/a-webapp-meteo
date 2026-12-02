from time import perf_counter

import asyncpg
from fastapi import APIRouter, Depends

from ..config import APP_VERSION, get_settings
from ..db import get_connection
from ..models import HealthResponse, LastRun, StatsResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", version=APP_VERSION)


@router.get("/stats", response_model=StatsResponse)
async def stats(conn: asyncpg.Connection = Depends(get_connection)) -> StatsResponse:
    start = perf_counter()
    await conn.fetchval("select 1")
    latency = max(0, round((perf_counter() - start) * 1000))

    counts = await conn.fetchrow(
        """
        select
          (select count(*) from locations) as locations,
          (select count(*) from observations) as observations,
          (select count(*) from sync_runs) as sync_runs
        """
    )
    last = await conn.fetchrow(
        """
        select id, started_at, finished_at, status, rows_upserted, error
        from sync_runs
        order by started_at desc
        limit 1
        """
    )
    return StatsResponse(
        version=APP_VERSION,
        debug_enabled=get_settings().enable_debug_endpoints,
        db_latency_ms=latency,
        counts={key: int(counts[key]) for key in ("locations", "observations", "sync_runs")},
        last_run=LastRun(**dict(last)) if last else None,
    )
