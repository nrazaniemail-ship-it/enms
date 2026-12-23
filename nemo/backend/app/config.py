"""Runtime configuration, read from environment (prefix EMP_)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="EMP_", env_file=".env", extra="ignore")

    # Provisional security policy: pending product-owner approval.
    session_hours: int = 8
    max_failures: int = 5
    lock_minutes: int = 15
    ip_max_failures: int = 30
    cookie_secure: bool = True
    database_url: str = "sqlite:///./dev.db"
    storage_dir: str = "./storage"
    max_upload_mb: int = 20
    # Separation of duties: nobody approves what they created. Single-person plants may switch this off
    # (EMP_SEGREGATION_OF_DUTIES=false); the decision is then an explicit, visible configuration.
    segregation_of_duties: bool = True
    log_level: str = "INFO"
    # Version string stamped on every bill (traceability: who/what produced the numbers).
    pipeline_version: str = "manual-0.1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
