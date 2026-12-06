import json
import logging
import os
from contextlib import asynccontextmanager

import asyncpg
import sentry_sdk
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .config import APP_VERSION, get_settings
from .db import _redact
from .errors import ApiError
from .routes import debug, health, locations, observations, sync, sync_runs

logging.basicConfig(level=logging.INFO, format="%(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logger = logging.getLogger("meteo.api")

settings = get_settings()
if settings.sentry_dsn:
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.environment,
        release=os.getenv("RENDER_GIT_COMMIT"),
        traces_sample_rate=settings.sentry_traces_sample_rate,
        max_request_body_size="never",
        data_collection={
            "user_info": False,
            "cookies": {"mode": "off"},
            "http_headers": {"request": {"mode": "off"}},
            "http_bodies": [],
            "url_query_params": {"mode": "off"},
            "stack_frame_variables": False,
            "database_query_data": False,
        },
    )
    sentry_sdk.set_tag("service", "api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await db.close_pool()


app = FastAPI(title="Meteo Lab API", version=APP_VERSION, lifespan=lifespan)


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: dict | list | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict = {"error": {"code": code, "message": message}}
    if details:
        body["error"]["details"] = details
    return JSONResponse(status_code=status_code, content=body, headers=headers)


@app.exception_handler(ApiError)
async def handle_api_error(request: Request, exc: ApiError) -> JSONResponse:
    if exc.status_code >= 500:
        sentry_sdk.capture_exception(exc)
    return error_response(exc.status_code, exc.code, exc.message, exc.details, exc.headers)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    details = [
        {
            "field": ".".join(str(part) for part in error.get("loc", [])),
            "message": error.get("msg", ""),
        }
        for error in exc.errors()
    ]
    return error_response(422, "invalid_filter", "parametri della richiesta non validi", details)


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    if exc.status_code >= 500:
        sentry_sdk.capture_exception(exc)
    code = {401: "invalid_token", 404: "not_found"}.get(exc.status_code, "internal")
    return error_response(exc.status_code, code, str(exc.detail))


DB_EXCEPTIONS = (
    asyncpg.PostgresError,
    asyncpg.InterfaceError,
    asyncpg.InternalClientError,
    OSError,
)


async def handle_db_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        json.dumps(
            {
                "level": "error",
                "event": "db_error",
                "error_type": type(exc).__name__,
                "detail": _redact(str(exc)),
            }
        ),
        exc_info=exc,
    )
    sentry_sdk.capture_exception(exc)
    return error_response(503, "db_unavailable", "database non raggiungibile")


for exc_type in DB_EXCEPTIONS:
    app.add_exception_handler(exc_type, handle_db_error)


@app.exception_handler(Exception)
async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        json.dumps(
            {
                "level": "error",
                "event": "unhandled_error",
                "error_type": type(exc).__name__,
            }
        ),
        exc_info=exc,
    )
    sentry_sdk.capture_exception(exc)
    return error_response(500, "internal", "errore interno")


app.include_router(health.router)
app.include_router(locations.router)
app.include_router(observations.router)
app.include_router(sync.router)
app.include_router(sync_runs.router)
if settings.enable_debug_endpoints:
    app.include_router(debug.router)
