import secrets

from fastapi import APIRouter, Header
from pydantic import BaseModel

from ..config import get_settings
from ..errors import ApiError
from ..models import SyncResponse
from ..services.sync_service import run_sync

router = APIRouter(tags=["sync"])


class SyncRequest(BaseModel):
    locations: list[str] | None = None


@router.post("/sync", response_model=SyncResponse)
async def sync(
    payload: SyncRequest | None = None,
    x_sync_token: str | None = Header(None, alias="X-Sync-Token"),
) -> SyncResponse:
    expected = get_settings().sync_token
    if not x_sync_token or not secrets.compare_digest(x_sync_token, expected):
        raise ApiError(401, "invalid_token", "token di sync mancante o errato")

    summary = await run_sync(payload.locations if payload else None)
    return SyncResponse(
        run_id=summary.run_id,
        status="ok",
        locations_total=summary.locations_total,
        rows_upserted=summary.rows_upserted,
        upstream_calls=summary.upstream_calls,
        duration_ms=summary.duration_ms,
    )
