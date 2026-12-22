from datetime import date, datetime

from sqlalchemy import JSON, BigInteger, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.auth.models import utcnow
from app.db import Base
from app.models import PK


class OrgProject(Base):
    __tablename__ = "org_project"
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    name: Mapped[str] = mapped_column(String(160))
    standard: Mapped[str] = mapped_column(String(32))          # catalogue slug
    edition: Mapped[str] = mapped_column(String(96))           # edition label at creation time
    template_version: Mapped[int] = mapped_column(Integer)     # path template the steps were copied from
    goal: Mapped[str] = mapped_column(String(16))              # implementation | certification
    target_date: Mapped[date | None] = mapped_column(Date)
    created_by: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ProjectStep(Base):  # snapshot: later template changes never rewrite a running project
    __tablename__ = "project_step"
    __table_args__ = (UniqueConstraint("project_id", "code"),)
    id: Mapped[int] = mapped_column(PK, primary_key=True, autoincrement=True)
    tenant_id: Mapped[int] = mapped_column(BigInteger, index=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("org_project.id"), index=True)
    code: Mapped[str] = mapped_column(String(16))
    position: Mapped[int] = mapped_column(Integer)
    phase: Mapped[str] = mapped_column(String(2))
    phase_title: Mapped[str] = mapped_column(String(64))
    clause: Mapped[str | None] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(Text)
    depends_on: Mapped[list] = mapped_column(JSON)
    route: Mapped[str | None] = mapped_column(String(64))
    check: Mapped[str | None] = mapped_column(String(32))
    ref_standard: Mapped[str | None] = mapped_column(String(32))  # where the detailed how-to lives
    status: Mapped[str] = mapped_column(String(16), default="todo")  # todo|doing|done|blocked|not_applicable
    note: Mapped[str | None] = mapped_column(Text)
    updated_by: Mapped[str | None] = mapped_column(String(64))
    updated_at: Mapped[datetime | None] = mapped_column(DateTime)
