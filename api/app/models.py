from datetime import datetime, timezone
from typing import Annotated

from pydantic import BaseModel, PlainSerializer, field_validator


def _iso_z(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


UtcDatetime = Annotated[datetime, PlainSerializer(_iso_z, return_type=str)]


class HealthResponse(BaseModel):
    status: str
    version: str


class LastRun(BaseModel):
    id: int
    started_at: UtcDatetime
    finished_at: UtcDatetime | None
    status: str
    rows_upserted: int | None
    error: str | None


class StatsResponse(BaseModel):
    version: str
    debug_enabled: bool
    db_latency_ms: int
    counts: dict[str, int]
    last_run: LastRun | None


class LocationItem(BaseModel):
    slug: str
    name: str
    country: str
    lat: float
    lon: float


class LocationList(BaseModel):
    items: list[LocationItem]


class ObservationItem(BaseModel):
    id: int
    location_slug: str
    location_name: str
    observed_at: UtcDatetime
    temperature_c: float | None
    humidity_pct: int | None
    precipitation_mm: float | None
    wind_kmh: float | None
    weather_code: int | None
    fetched_at: UtcDatetime

    @field_validator("temperature_c", "precipitation_mm", "wind_kmh", mode="before")
    @classmethod
    def round_metric(cls, value: float | None) -> float | None:
        return None if value is None else round(float(value), 1)


class ObservationList(BaseModel):
    items: list[ObservationItem]
    total: int
    limit: int
    offset: int


class SyncRunItem(BaseModel):
    id: int
    started_at: UtcDatetime
    finished_at: UtcDatetime | None
    status: str
    locations_total: int | None
    rows_upserted: int | None
    upstream_calls: int | None
    error: str | None


class SyncRunList(BaseModel):
    items: list[SyncRunItem]


class SyncResponse(BaseModel):
    run_id: int
    status: str
    locations_total: int
    rows_upserted: int
    upstream_calls: int
    duration_ms: int
