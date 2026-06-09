from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="allow",
    )

    yandex_art_api_key: str = ""
    yandex_art_model: str = ""
    max_file_size_mb: int = 10
    session_ttl_hours: int = 1
    upload_dir: str = "/tmp/furniture-sorter/uploads"
    port: int = 8081


@lru_cache()
def get_settings() -> Settings:
    return Settings()
