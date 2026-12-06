from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

import asyncpg
from fastapi import APIRouter, Depends, Query

from ..db import get_connection
from ..errors import ApiError
from ..models import ObservationItem, ObservationList

router = APIRouter(tags=["observations"])

ROME = ZoneInfo("Europe/Rome")

ORDER_SQL = {
    "observed_at.desc": "observed_at desc, id desc",
    "observed_at.asc": "observed_at asc, id asc",
    "temperature_c.desc": "temperature_c desc nulls last, observed_at desc",
    "temperature_c.asc": "temperature_c asc nulls last, observed_at desc",
}


def to_utc(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=ROME).astimezone(timezone.utc)


@router.get("/observations", response_model=ObservationList)
async def list_observations(
    location: str | None = Query(None, description="slug separati da virgola"),
    from_date: date | None = Query(None, alias="from"),
    to_date: date | None = Query(None, alias="to"),
    min_temp_c: float | None = Query(None),
    max_temp_c: float | None = Query(None),
    order: Literal[
        "observed_at.desc",
        "observed_at.asc",
        "temperature_c.desc",
        "temperature_c.asc",
    ] = Query("observed_at.desc"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    conn: asyncpg.Connection = Depends(get_connection),
) -> ObservationList:
    today = datetime.now(ROME).date()
    start_date = from_date or (today - timedelta(days=2))
    end_date = to_date or (today + timedelta(days=5))

    if start_date > end_date:
        raise ApiError(422, "invalid_filter", "from deve essere <= to", {"field": "from"})
    if (end_date - start_date).days > 30:
        raise ApiError(422, "invalid_filter", "intervallo massimo 31 giorni", {"field": "to"})
    if min_temp_c is not None and max_temp_c is not None and min_temp_c > max_temp_c:
        raise ApiError(
            422,
            "invalid_filter",
            "min_temp_c deve essere <= max_temp_c",
            {"field": "min_temp_c"},
        )

    slugs: list[str] | None = None
    if location:
        parsed = list(dict.fromkeys(part.strip() for part in location.split(",") if part.strip()))
        slugs = parsed or None
        if slugs:
            known = await conn.fetch(
                "select slug from locations where slug = any($1::text[])", slugs
            )
            unknown = sorted(set(slugs) - {row["slug"] for row in known})
            if unknown:
                raise ApiError(422, "invalid_filter", "slug sconosciuto", {"slugs": unknown})

    where = """
        where ($1::text[] is null or location_slug = any($1::text[]))
          and observed_at >= $2
          and observed_at < $3
          and ($4::real is null or temperature_c >= $4)
          and ($5::real is null or temperature_c <= $5)
    """
    params = [slugs, to_utc(start_date), to_utc(end_date + timedelta(days=1)), min_temp_c, max_temp_c]

    total = await conn.fetchval(f"select count(*) from observation_feed {where}", *params)
    rows = await conn.fetch(
        f"select * from observation_feed {where} order by {ORDER_SQL[order]} limit $6 offset $7",
        *params,
        limit,
        offset,
    )
    return ObservationList(
        items=[ObservationItem(**dict(row)) for row in rows],
        total=int(total),
        limit=limit,
        offset=offset,
    )
