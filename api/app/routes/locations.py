import asyncpg
from fastapi import APIRouter, Depends

from ..db import get_connection
from ..models import LocationItem, LocationList

router = APIRouter(tags=["locations"])


@router.get("/locations", response_model=LocationList)
async def list_locations(
    conn: asyncpg.Connection = Depends(get_connection),
) -> LocationList:
    rows = await conn.fetch(
        "select slug, name, country, lat, lon from locations order by name"
    )
    return LocationList(items=[LocationItem(**dict(row)) for row in rows])
