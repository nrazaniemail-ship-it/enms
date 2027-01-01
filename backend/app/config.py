"""Runtime configuration, read from environment (prefix EMP_)."""
from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="EMP_", env_file=".env", extra="ignore")

    @field_validator("cookie_samesite")
    @classmethod
    def normalize_cookie_samesite(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"lax", "strict", "none"}:
            raise ValueError("EMP_COOKIE_SAMESITE must be lax, strict, or none")
        return normalized

    @model_validator(mode="after")
    def validate_browser_security(self):
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("SameSite=None cookies require EMP_COOKIE_SECURE=true")
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        if "*" in origins:
            raise ValueError("credentialed CORS cannot use wildcard origins")
        for origin in origins:
            parsed = urlsplit(origin)
            if (parsed.scheme not in {"http", "https"} or not parsed.netloc
                    or parsed.path or parsed.query or parsed.fragment or parsed.username or parsed.password):
                raise ValueError(f"invalid CORS origin: {origin}")
        if not self.smtp_starttls:
            raise ValueError("The SMTP adapter requires STARTTLS")
        if self.smtp_username and not self.smtp_password:
            raise ValueError("SMTP_USERNAME requires SMTP_PASSWORD")
        if self.smtp_password and not self.smtp_username:
            raise ValueError("SMTP_PASSWORD requires SMTP_USERNAME")
        if self.public_app_url:
            public_url = urlsplit(self.public_app_url)
            if (public_url.scheme != "https" or not public_url.netloc or public_url.query
                    or public_url.fragment or public_url.username or public_url.password):
                raise ValueError("EMP_PUBLIC_APP_URL must be a valid public HTTPS URL without query or fragment")
        if self.smtp_timeout_seconds < 1 or self.smtp_timeout_seconds > 120:
            raise ValueError("SMTP timeout must be between 1 and 120 seconds")
        if self.auth_throttle_key and len(self.auth_throttle_key.encode("utf-8")) < 32:
            raise ValueError("EMP_AUTH_THROTTLE_KEY must contain at least 32 bytes")
        if self.password_change_session_minutes < 1 or self.password_change_session_minutes > 30:
            raise ValueError("password-change sessions must be between 1 and 30 minutes")
        return self

    session_hours: int = 12
    session_idle_minutes: int = 30
    password_change_session_minutes: int = 10
    max_failures: int = 5
    lock_minutes: int = 15
    ip_max_failures: int = 30
    cookie_secure: bool = True
    cookie_samesite: str = "none"
    cors_origins: str = ""
    mfa_encryption_key: str | None = None
    outbox_encryption_key: str | None = None
    auth_throttle_key: str | None = None
    public_app_url: str = ""
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None
    smtp_starttls: bool = True
    smtp_timeout_seconds: int = 15
    database_url: str = "sqlite:///./dev.db"
    storage_dir: str = "./storage"
    max_upload_mb: int = 20
    segregation_of_duties: bool = True
    signing_key: str | None = None
    signing_public_keys_old: str = ""
    log_level: str = "INFO"
    pipeline_version: str = "manual-0.1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
