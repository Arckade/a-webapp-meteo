import asyncio
import math
from datetime import datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo

import httpx

ROME = ZoneInfo("Europe/Rome")

HOURLY_VARIABLES = (
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "wind_speed_10m",
    "weather_code",
)


class UpstreamError(Exception):
    code = "upstream_unavailable"

    def __init__(self, message: str, *, calls: int = 1, retryable: bool = True) -> None:
        super().__init__(message)
        self.calls = calls
        self.retryable = retryable


class UpstreamMalformed(UpstreamError):
    code = "upstream_malformed"

    def __init__(self, message: str, *, calls: int = 1) -> None:
        super().__init__(message, calls=calls, retryable=False)


def parse_local_time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=ROME)
    return parsed.astimezone(timezone.utc)


def _number(value: Any) -> float | None:
    if value is None:
        return None
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("valore numerico non finito")
    return number


def _integer(value: Any) -> int | None:
    return None if value is None else int(round(float(value)))


async def _request(locations: list[dict], base_url: str, timeout: float) -> tuple[Any, int]:
    params = {
        "latitude": ",".join(f"{float(location['lat']):.4f}" for location in locations),
        "longitude": ",".join(f"{float(location['lon']):.4f}" for location in locations),
        "hourly": ",".join(HOURLY_VARIABLES),
        "timezone": "Europe/Rome",
        "past_days": 2,
        "forecast_days": 5,
        "temperature_unit": "celsius",
        "wind_speed_unit": "kmh",
        "precipitation_unit": "mm",
    }
    url = f"{base_url.rstrip('/')}/forecast"
    calls = 0
    last_error: Exception | None = None

    while calls < 2:
        calls += 1
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.get(url, params=params)
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_error = exc
            if calls < 2:
                await asyncio.sleep(0.5)
                continue
            raise UpstreamError("Open-Meteo non raggiungibile", calls=calls) from exc

        if response.status_code >= 500:
            if calls < 2:
                await asyncio.sleep(0.5)
                continue
            raise UpstreamError(
                f"Open-Meteo ha risposto {response.status_code}", calls=calls
            )
        if response.status_code >= 400:
            raise UpstreamError(
                f"Open-Meteo ha risposto {response.status_code}",
                calls=calls,
                retryable=False,
            )
        try:
            return response.json(), calls
        except ValueError as exc:
            raise UpstreamMalformed("payload Open-Meteo non è JSON", calls=calls) from exc

    raise UpstreamError("Open-Meteo non raggiungibile", calls=calls) from last_error


async def fetch_observations(
    locations: list[dict],
    *,
    base_url: str,
    timeout: float = 10.0,
) -> tuple[list[tuple], int]:
    if not locations:
        return [], 0

    payload, calls = await _request(locations, base_url, timeout)

    if isinstance(payload, dict) and len(locations) == 1:
        payload = [payload]
    if not isinstance(payload, list) or len(payload) != len(locations):
        raise UpstreamMalformed(
            "numero di località nella risposta non coerente", calls=calls
        )

    rows: list[tuple] = []
    for location, item in zip(locations, payload):
        hourly = item.get("hourly") if isinstance(item, dict) else None
        if not isinstance(hourly, dict):
            raise UpstreamMalformed("blocco hourly mancante", calls=calls)

        times = hourly.get("time")
        if not isinstance(times, list) or not times:
            raise UpstreamMalformed("serie temporale mancante", calls=calls)

        series: dict[str, list] = {}
        for name in HOURLY_VARIABLES:
            values = hourly.get(name)
            if not isinstance(values, list) or len(values) != len(times):
                raise UpstreamMalformed(f"serie {name} non coerente", calls=calls)
            series[name] = values

        for index, raw_time in enumerate(times):
            try:
                temperature = _number(series["temperature_2m"][index])
            except (TypeError, ValueError, OverflowError) as exc:
                raise UpstreamMalformed(
                    "valore temperature_2m non valido", calls=calls
                ) from exc
            if temperature is None:
                continue
            try:
                observed_at = parse_local_time(raw_time)
            except ValueError as exc:
                raise UpstreamMalformed("timestamp non valido", calls=calls) from exc

            try:
                humidity = _integer(series["relative_humidity_2m"][index])
                precipitation = _number(series["precipitation"][index])
                wind = _number(series["wind_speed_10m"][index])
                weather = _integer(series["weather_code"][index])
            except (TypeError, ValueError, OverflowError) as exc:
                raise UpstreamMalformed("valore orario non valido", calls=calls) from exc

            if humidity is not None:
                humidity = max(0, min(100, humidity))
            if weather is not None:
                weather = max(0, min(99, weather))

            rows.append(
                (
                    location["id"],
                    observed_at,
                    temperature,
                    humidity,
                    None if precipitation is None else max(0.0, precipitation),
                    None if wind is None else max(0.0, wind),
                    weather,
                )
            )

    return rows, calls
