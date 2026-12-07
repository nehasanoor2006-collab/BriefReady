"""Application configuration loaded securely from environment variables."""

from functools import lru_cache
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.app_name: str = "BriefReady API"
        self.secret_key: str = os.getenv(
            "BRIEFREADY_SECRET_KEY", "briefready-dev-secret-change-in-production"
        )
        db_path_env = os.getenv("BRIEFREADY_DB_PATH", "briefready.db")
        db_path = Path(db_path_env)
        if not db_path.is_absolute():
            db_path = BASE_DIR / db_path
        self.db_path: str = str(db_path)

        cors_raw = os.getenv(
            "BRIEFREADY_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        )
        self.cors_origins: list[str] = [
            origin.strip() for origin in cors_raw.split(",") if origin.strip()
        ]

        self.llm_provider: str = os.getenv("LLM_PROVIDER", "").strip().lower()
        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_base_url: str = os.getenv(
            "OPENAI_BASE_URL", "https://api.openai.com/v1"
        ).strip().rstrip("/")
        self.openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()

        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

    def active_llm_provider(self) -> str | None:
        """Return the configured live LLM provider name, or None for Demo Mode."""
        if self.llm_provider == "openai" and self.openai_api_key:
            return "openai"
        if self.llm_provider == "gemini" and self.gemini_api_key:
            return "gemini"
        if not self.llm_provider:
            if self.openai_api_key:
                return "openai"
            if self.gemini_api_key:
                return "gemini"
        return None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
