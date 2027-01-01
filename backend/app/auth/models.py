"""Native identity tables. All timestamps are naive UTC. Raw passwords/tokens are never stored."""
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models import PK


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "app_user"
    __table_args__ = (
        Index("ix_app_user_recovery_token", "recovery_token_hash"),
        Index("uq_app_user_email", "email", unique=True),
        Index("uq_app_user_pending_email", "pending_email", unique=True),
    )
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    # Username is the sole login identifier; display_name is the profile label and email is delivery-only.
    username: Mapped[str] = mapped_column(String(64), unique=True)
    display_name: Mapped[str | None] = mapped_column(String(120))
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    pending_email: Mapped[str | None] = mapped_column(String(254))
    email_change_token_hash: Mapped[str | None] = mapped_column(String(64))
    email_change_expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    failed_count: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_secret_encrypted: Mapped[str | None] = mapped_column(String(512))
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_last_counter: Mapped[int | None] = mapped_column(BigInteger)
    mfa_pending_expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    recovery_code_hashes: Mapped[list] = mapped_column(JSON, default=list)
    recovery_token_hash: Mapped[str | None] = mapped_column(String(64))
    recovery_token_expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    recovery_token_portal: Mapped[str | None] = mapped_column(String(16))
    recovery_token_tenant_id: Mapped[int | None] = mapped_column(BigInteger)


class Membership(Base):
    __tablename__ = "membership"
    __table_args__ = (
        UniqueConstraint("user_id", "tenant_id"),
        Index("ix_membership_portal_tenant", "portal", "tenant_id"),
    )
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id"), index=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger)
    role: Mapped[str] = mapped_column(String(32))
    portal: Mapped[str] = mapped_column(String(16), default="club")


class AuthSession(Base):
    __tablename__ = "auth_session"
    __table_args__ = (
        Index("ix_auth_session_portal", "portal"),
        Index("ix_auth_session_expiry_revoked", "expires_at", "revoked_at"),
        Index("ix_auth_session_user_portal_active", "user_id", "portal", "revoked_at"),
    )
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id"), index=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger)
    portal: Mapped[str] = mapped_column(String(16), default="club")
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    csrf_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime)
    last_ip: Mapped[str | None] = mapped_column(String(64))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime)
    family_id: Mapped[str | None] = mapped_column(String(36), index=True)
    purpose: Mapped[str] = mapped_column(String(24), default="standard")
    replaced_by_id: Mapped[int | None] = mapped_column(BigInteger)


class AuthOutbox(Base):
    __tablename__ = "auth_outbox"
    __table_args__ = (Index("ix_auth_outbox_ready", "status", "available_at", "id"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(40))
    recipient: Mapped[str] = mapped_column(String(254))
    payload_encrypted: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="pending")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    available_at: Mapped[datetime] = mapped_column(DateTime)
    locked_at: Mapped[datetime | None] = mapped_column(DateTime)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime)
    last_error: Mapped[str | None] = mapped_column(String(500))
    tenant_id: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AuthLoginBucket(Base):
    __tablename__ = "auth_login_bucket"
    __table_args__ = (Index("ix_auth_login_bucket_blocked", "blocked_until"),)
    key_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_started_at: Mapped[datetime] = mapped_column(DateTime)
    failures: Mapped[int] = mapped_column(Integer, default=0)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime)


class SecurityEvent(Base):
    __tablename__ = "security_event"
    # INSERT RETURNING would also require SELECT visibility under PostgreSQL RLS.
    # Pre-authentication rows are intentionally not globally selectable; fetch
    # generated IDs with a follow-up query only when a tenant policy permits it.
    __table_args__ = (
        Index("ix_security_event_kind_at", "kind", "at"),
        Index("ix_security_event_portal_tenant_at", "portal", "tenant_id", "at"),
        Index("ix_security_event_user_at", "user_id", "at"),
        Index("ix_security_event_ip_kind_at", "ip", "kind", "at"),
        {"implicit_returning": False},
    )
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(32))
    user_id: Mapped[int | None] = mapped_column(BigInteger)
    actor_id: Mapped[int | None] = mapped_column(BigInteger)
    ip: Mapped[str | None] = mapped_column(String(64), index=True)
    portal: Mapped[str | None] = mapped_column(String(16))
    tenant_id: Mapped[int | None] = mapped_column(BigInteger)
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
