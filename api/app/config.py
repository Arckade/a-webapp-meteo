from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

APP_VERSION = "0.1.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql://meteo:meteo@127.0.0.1:5432/meteo"
    sync_token: str = "dev-token"
    open_meteo_base_url: str = "https://api.open-meteo.com/v1"
    environment: str = "development"
    enable_debug_endpoints: bool = False
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 1.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
