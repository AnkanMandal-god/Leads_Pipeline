import json
import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

SETTINGS_FILE = Path(__file__).parent / "pipeline_settings.json"


def _load_json() -> dict:
    try:
        if SETTINGS_FILE.exists():
            with open(SETTINGS_FILE) as f:
                return json.load(f)
    except Exception:
        pass
    return {}


def _get(section: dict, key: str, default):
    return section.get(key, default)


_j = _load_json()
_keys = _j.get("api_keys", {})
_scraper = _j.get("scraper", {})
_auditor = _j.get("auditor", {})
_pipeline = _j.get("pipeline", {})


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database — reads from Replit's built-in Postgres env vars
    DB_HOST: str = os.getenv("PGHOST", "localhost")
    DB_PORT: int = int(os.getenv("PGPORT", "5432"))
    DB_NAME: str = os.getenv("PGDATABASE", "postgres")
    DB_USER: str = os.getenv("PGUSER", "postgres")
    DB_PASSWORD: str = os.getenv("PGPASSWORD", "")

    # API Keys — loaded from pipeline_settings.json, fall back to env/placeholder
    OPENAI_API_KEY: str = _get(_keys, "OPENAI_API_KEY", os.getenv("OPENAI_API_KEY", "sk-placeholder"))
    APOLLO_API_KEY: str = _get(_keys, "APOLLO_API_KEY", os.getenv("APOLLO_API_KEY", "apollo-placeholder"))
    OUTSCRAPER_API_KEY: str = _get(_keys, "OUTSCRAPER_API_KEY", os.getenv("OUTSCRAPER_API_KEY", "outscraper-placeholder"))
    PAGESPEED_API_KEY: str = _get(_keys, "PAGESPEED_API_KEY", os.getenv("PAGESPEED_API_KEY", ""))

    # Scraper settings
    SCRAPER_QUERY: str = _get(_scraper, "query", "gym")
    SCRAPER_LOCATION: str = _get(_scraper, "location", "New York, NY")
    SCRAPER_LIMIT: int = int(_get(_scraper, "limit", 20))

    # Auditor thresholds — leads with mobile score < PASS get audited, >= DISCARD get discarded
    AUDIT_MOBILE_PASS_THRESHOLD: int = int(_get(_auditor, "mobile_pass_threshold", 50))
    AUDIT_MOBILE_DISCARD_THRESHOLD: int = int(_get(_auditor, "mobile_discard_threshold", 60))
    OPENAI_MODEL: str = _get(_auditor, "openai_model", "gpt-4o-mini")
    OPENAI_MAX_TOKENS: int = int(_get(_auditor, "openai_max_tokens", 300))

    # Pipeline loop settings
    POLL_INTERVAL_SECONDS: int = int(_get(_pipeline, "poll_interval_seconds", 60))
    MAX_AUDIT_CONCURRENCY: int = int(_get(_pipeline, "max_audit_concurrency", 5))


def reload_settings() -> "Settings":
    """Re-read pipeline_settings.json and return a fresh Settings instance."""
    global _j, _keys, _scraper, _auditor, _pipeline
    _j = _load_json()
    _keys = _j.get("api_keys", {})
    _scraper = _j.get("scraper", {})
    _auditor = _j.get("auditor", {})
    _pipeline = _j.get("pipeline", {})
    return Settings()


settings = Settings()
