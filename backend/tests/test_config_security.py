from pydantic import ValidationError
import pytest

from app.config import Settings


def test_cookie_and_cors_security_settings_reject_unsafe_values():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cookie_secure=False, cookie_samesite="none")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_origins="*")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_origins="https://trusted.example/path")


def test_cookie_and_cors_security_settings_accept_exact_secure_origins():
    settings = Settings(
        _env_file=None,
        cookie_secure=True,
        cookie_samesite="NONE",
        cors_origins="https://center.example,https://club.example",
    )
    assert settings.cookie_samesite == "none"
