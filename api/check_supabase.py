import asyncio
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

from app.config import get_settings
from app.db import close_pool, ensure_pool


async def main() -> int:
    os.chdir(BASE_DIR)
    host_info = urlsplit(get_settings().database_url)
    print(f"Connessione a {host_info.hostname}:{host_info.port or 5432} ...")

    try:
        pool = await ensure_pool()
        async with pool.acquire() as conn:
            version = await conn.fetchval("select version()")
            database = await conn.fetchval("select current_database()")
            user = await conn.fetchval("select current_user")
            server_time = await conn.fetchval("select now()")
    except Exception as exc:
        print(f"Connessione fallita: {type(exc).__name__}: {exc}")
        return 1
    finally:
        await close_pool()

    print("Connessione riuscita")
    print(f"  database: {database}")
    print(f"  utente:   {user}")
    print(f"  versione: {version}")
    print(f"  ora:      {server_time}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
