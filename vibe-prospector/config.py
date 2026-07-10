from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "postgres"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = ""

    OPENAI_API_KEY: str = "sk-placeholder"
    APOLLO_API_KEY: str = "apollo-placeholder"
    OUTSCRAPER_API_KEY: str = "outscraper-placeholder"
    PAGESPEED_API_KEY: str = ""


settings = Settings()
