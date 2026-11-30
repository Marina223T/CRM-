import os
from pathlib import Path
from typing import Literal
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"

DEFAULT_DEV_SECRET = "navigen-secret-key-change-in-production-2026-phase1b-secure"
DEFAULT_DEV_BOOTSTRAP = "navigen-first-admin-bootstrap-secret-2026"


class Settings(BaseSettings):
    APP_NAME: str = "Navigen Distribution Suite API"
    APP_ENV: Literal["development", "test", "staging", "production"] = "development"
    DATABASE_URL: str
    SECRET_KEY: str = DEFAULT_DEV_SECRET
    BOOTSTRAP_SECRET: str = DEFAULT_DEV_BOOTSTRAP
    FRONTEND_URL: str = "http://localhost:3000"
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]

    # Session Cookies
    COOKIE_NAME: str = "navigen_session"
    COOKIE_SECURE: bool = False
    COOKIE_DOMAIN: str | None = None
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # CSRF Protection
    CSRF_ENABLED: bool = True
    CSRF_COOKIE_NAME: str = "navigen_csrf"
    CSRF_HEADER_NAME: str = "X-CSRF-Token"
    CSRF_COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    CSRF_COOKIE_SECURE: bool = False

    # Rate Limiting
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_STORAGE: Literal["memory", "redis"] = "memory"
    REDIS_URL: str | None = None
    RATE_LIMIT_LOGIN_MAX: int = 5
    RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = 300  # 5 minutes
    RATE_LIMIT_OTP_MAX: int = 10
    RATE_LIMIT_OTP_WINDOW_SECONDS: int = 300  # 5 minutes
    RATE_LIMIT_PW_RESET_MAX: int = 5
    RATE_LIMIT_PW_RESET_WINDOW_SECONDS: int = 900  # 15 minutes
    RATE_LIMIT_REGISTRATION_MAX: int = 5
    RATE_LIMIT_REGISTRATION_WINDOW_SECONDS: int = 3600  # 1 hour
    RATE_LIMIT_INVITATION_ACCEPT_MAX: int = 5
    RATE_LIMIT_INVITATION_ACCEPT_WINDOW_SECONDS: int = 900  # 15 minutes

    # Security Headers & Request Limits
    MAX_REQUEST_BODY_BYTES: int = 5 * 1024 * 1024  # 5 MB
    HSTS_ENABLED: bool = False
    HSTS_MAX_AGE_SECONDS: int = 31536000

    # Email / SMTP
    EMAIL_PROVIDER: str = "smtp"
    EMAIL_FROM: str = "noreply@navigenpharma.net"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = True

    # Tokens & Lifecycles
    OTP_EXPIRY_MINUTES: int = 15
    OTP_MAX_ATTEMPTS: int = 5
    PASSWORD_RESET_EXPIRY_HOURS: int = 1
    INVITATION_EXPIRY_HOURS: int = 72
    SESSION_IDLE_TIMEOUT_SECONDS: int = 86400  # 24 hours
    SESSION_ABSOLUTE_TIMEOUT_SECONDS: int = 604800  # 7 days

    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE) if _ENV_FILE.exists() else ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_production_configuration(self) -> "Settings":
        """Fail startup in production when required secrets are missing, weak, or default."""
        if self.APP_ENV == "production":
            # 1. Validate SECRET_KEY
            if not self.SECRET_KEY or len(self.SECRET_KEY) < 32:
                raise ValueError("In production, SECRET_KEY must be at least 32 characters long.")
            if self.SECRET_KEY == DEFAULT_DEV_SECRET or "change-in-production" in self.SECRET_KEY:
                raise ValueError("In production, SECRET_KEY cannot use default development values.")

            # 2. Validate BOOTSTRAP_SECRET
            if not self.BOOTSTRAP_SECRET or len(self.BOOTSTRAP_SECRET) < 32:
                raise ValueError("In production, BOOTSTRAP_SECRET must be at least 32 characters long.")
            if self.BOOTSTRAP_SECRET == DEFAULT_DEV_BOOTSTRAP:
                raise ValueError("In production, BOOTSTRAP_SECRET cannot use default development values.")

            # 3. Enforce secure cookies in production
            self.COOKIE_SECURE = True
            self.CSRF_COOKIE_SECURE = True
            self.HSTS_ENABLED = True

        return self


settings = Settings()
