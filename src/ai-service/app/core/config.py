from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    INTERNAL_API_KEY: str = ""
    LLM_API_KEY: str = ""
    LLM_BASE_URL: str = "https://api.openai.com/v1"
    LLM_MODEL: str = "gpt-4o-mini"

    MIN_MEANINGFUL_CHARS: int = 50
    SCANNED_PDF_MIN_CHARS_PER_PAGE: int = 40
    MAX_FILE_SIZE_BYTES: int = 10 * 1024 * 1024  # 10 MB (single PDF)
    MAX_TOTAL_IMAGES_SIZE_BYTES: int = 20 * 1024 * 1024  # 20 MB (1-10 images total)
    MAX_IMAGE_COUNT: int = 10

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
