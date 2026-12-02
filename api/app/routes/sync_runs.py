import asyncpg
from fastapi import APIRouter, Depends, Query

from ..db import get_connection
from ..errors import ApiError
from ..models import SyncRunItem, SyncRunList

router = APIRouter(tags=["sync"])

COLUMNS = """
    id, started_at, finished_at, status, locations_total,
    rows_upserted, upstream_calls, error
"""


@router.get("/sync-runs", response_model=SyncRunList)
async def list_runs(
    limit: int = Query(10, ge=1, le=50),
    conn: asyncpg.Connection = Depends(get_connection),
) -> SyncRunList:
    rows = await conn.fetch(
        f"select {COLUMNS} from sync_runs order by started_at desc limit $1", limit
    )
    return SyncRunList(items=[SyncRunItem(**dict(row)) for row in rows])


@router.get("/sync-runs/{run_id}", response_model=SyncRunItem)
async def get_run(
    run_id: int,
    conn: asyncpg.Connection = Depends(get_connection),
) -> SyncRunItem:
    row = await conn.fetchrow(f"select {COLUMNS} from sync_runs where id = $1", run_id)
    if row is None:
        raise ApiError(404, "not_found", "run non trovata")
    return SyncRunItem(**dict(row))
