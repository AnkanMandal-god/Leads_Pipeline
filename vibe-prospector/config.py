import os
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database — reads from Replit's built-in Postgres env vars if present
    DB_HOST: str = os.getenv("PGHOST", "localhost")
    DB_PORT: int = int(os.getenv("PGPORT", "5432"))
    DB_NAME: str = os.getenv("PGDATABASE", "postgres")
    DB_USER: str = os.getenv("PGUSER", "postgres")
    DB_PASSWORD: str = os.getenv("PGPASSWORD", "")

    OPENAI_API_KEY: str = "sk-placeholder"
    APOLLO_API_KEY: str = "apollo-placeholder"
    OUTSCRAPER_API_KEY: str = "outscraper-placeholder"
    PAGESPEED_API_KEY: str = ""


settings = Settings()
