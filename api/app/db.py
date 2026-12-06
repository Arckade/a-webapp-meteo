import asyncio
import logging
import re
import ssl
from collections.abc import AsyncIterator
from urllib.parse import (
    SplitResult,
    parse_qsl,
    quote,
    unquote,
    urlencode,
    urlsplit,
    urlunsplit,
)

import asyncpg

from .config import get_settings
from .errors import ApiError

logger = logging.getLogger("meteo.api")

_pool: asyncpg.Pool | None = None
_lock = asyncio.Lock()


def _redact(message: str) -> str:
    message = re.sub(r"://[^@\s]+@", "://<redacted>@", message)
    return re.sub(r"(?i)(password=)[^\s&]+", r"\1<redacted>", message)


def _encode_userinfo(parts: SplitResult) -> str:
    if parts.username is None:
        return parts.netloc
    userinfo = quote(unquote(parts.username), safe="")
    if parts.password is not None:
        userinfo += ":" + quote(unquote(parts.password), safe="")
    host = parts.hostname or ""
    if ":" in host:
        host = f"[{host}]"
    if parts.port is not None:
        host = f"{host}:{parts.port}"
    return f"{userinfo}@{host}"


def normalize_dsn(url: str) -> tuple[str, ssl.SSLContext | None]:
    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query))
    sslmode = query.pop("sslmode", None)
    dsn = urlunsplit(
        (parts.scheme, _encode_userinfo(parts), parts.path, urlencode(query), parts.fragment)
    )
    if not sslmode or sslmode == "disable":
        context = None
    elif sslmode in {"allow", "prefer", "require"}:
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
    else:
        context = ssl.create_default_context()
    return dsn, context


async def ensure_pool() -> asyncpg.Pool:
    global _pool
    if _pool is not None:
        return _pool
    async with _lock:
        if _pool is None:
            dsn, context = normalize_dsn(get_settings().database_url)
            _pool = await asyncpg.create_pool(
                dsn=dsn,
                ssl=context,
                min_size=1,
                max_size=5,
                timeout=10,
                command_timeout=10,
            )
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


async def get_connection() -> AsyncIterator[asyncpg.Connection]:
    try:
        pool = await ensure_pool()
        connection = await pool.acquire()
    except Exception as exc:
        logger.warning("database unavailable: %s: %s", type(exc).__name__, _redact(str(exc)))
        raise ApiError(503, "db_unavailable", "database non raggiungibile") from exc
    try:
        yield connection
    finally:
        await pool.release(connection)
