from pydantic_settings import BaseSettings
from functools import lru_cache
import os


class Settings(BaseSettings):
    yandex_art_api_key: str = "AQVN39kofBEHI_ol0gxNO2tgwwG1N5LPipMF5SMl"
    yandex_art_model: str = "art://b1g0i9ec4ojktqk4t58k/aliceai-image-art-3.0/latest"
    max_file_size_mb: int = 10
    session_ttl_hours: int = 1
    upload_dir: str = "/tmp/furniture-sorter/uploads"
    port: int = 8081

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "allow"


@lru_cache()
def get_settings() -> Settings:
    return Settings()