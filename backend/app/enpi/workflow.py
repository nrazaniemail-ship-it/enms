"""End-to-end baseline workflow: data -> quality -> fit -> acceptance -> hold-out -> versioned record -> approval."""
from dataclasses import asdict, dataclass
from datetime import datetime, timezone

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.enpi.models import EnergyBaseline
from app.enpi.quality import assess
from app.enpi.stats import (POLICIES, AcceptancePolicy, Check, check_acceptance, fit_baseline, is_accepted,
                            validate_holdout)


@dataclass
class BaselineReport:
    target: str
    drivers: list
    granularity: str
    period_start: str
    period_end: str
    n_train: int
    n_holdout: int
    coefficients: dict
    metrics: dict
    holdout: dict | None
    checks: list
    quality: list
    accepted: bool
    policy: dict

    def as_dict(self) -> dict:
        return asdict(self)


def build_baseline(df: pd.DataFrame, target: str, drivers: list[str], granularity: str = "daily",
                   holdout_fraction: float = 0.2, policy: AcceptancePolicy | None = None,
                   excluded_dates: frozenset = frozenset()) -> BaselineReport:
    """`excluded_dates`: days removed because of APPROVED non-routine events. They are not missing data, so they are
    taken out of the expected-days count of the quality check (otherwise a legitimate exclusion would fail it)."""
    policy = policy or POLICIES[granularity]
    df = df.sort_index()
    lo, hi = df.index.min(), df.index.max()
    expected = (hi - lo).days + 1 - sum(1 for d in excluded_dates if lo <= d <= hi)
    qual = [assess(df, c, expected) for c in [target, *drivers]]
    n_hold = int(len(df) * holdout_fraction) if len(df) >= 40 else 0
    train, hold = (df.iloc[:-n_hold], df.iloc[-n_hold:]) if n_hold else (df, None)
    fit = fit_baseline(train, target, drivers)
    hres = validate_holdout(fit, hold) if hold is not None and len(hold) else None
    checks = check_acceptance(fit, policy, hres)
    q_ok = all(q.passed for q in qual)
    checks.insert(0, Check("DATA_QUALITY", q_ok, min(q.completeness for q in qual), 0.95,
                           "block"))
    return BaselineReport(
        target, list(drivers), granularity, str(train.index.min().date()), str(train.index.max().date()), fit.n,
        len(hold) if hold is not None else 0,
        {k: {"coef": fit.coef[k], "std_err": fit.std_err[k], "p": fit.p_values[k]} for k in fit.coef},
        {"r2": fit.r2, "adj_r2": fit.adj_r2, "cv_rmse": fit.cv_rmse, "nmbe": fit.nmbe, "dw": fit.durbin_watson,
         "vif": fit.vif, "rmse": fit.rmse, "influential_obs": len(fit.influential)},
        hres, [asdict(c) for c in checks], [asdict(q) for q in qual], is_accepted(checks), asdict(policy))


def save_baseline(db: Session, tenant_id: int, enpi_id: int, report: BaselineReport, created_by: str,
                  change_reason: str | None = None) -> EnergyBaseline:
    """New version every time; previous versions are never edited. Accepted -> 'validated', else 'rejected'."""
    last = db.scalar(select(EnergyBaseline).where(EnergyBaseline.tenant_id == tenant_id, EnergyBaseline.enpi_id == enpi_id)
                     .order_by(EnergyBaseline.version.desc()))
    b = EnergyBaseline(
        tenant_id=tenant_id, enpi_id=enpi_id, version=(last.version + 1) if last else 1,
        status="validated" if report.accepted else "rejected",
        period_start=datetime.fromisoformat(report.period_start).date(), period_end=datetime.fromisoformat(report.period_end).date(),
        granularity=report.granularity, target_code=report.target, n_obs=report.n_train,
        coefficients=report.coefficients, metrics=report.metrics, acceptance=report.checks, policy=report.policy,
        supersedes_id=last.id if last else None, change_reason=change_reason, created_by=created_by)
    db.add(b)
    db.commit()
    return b


class SeparationOfDuties(PermissionError):
    """The approver is the person who created the item."""


def approve_baseline(db: Session, tenant_id: int, baseline_id: int, approver: str,
                     enforce_sod: bool = False) -> EnergyBaseline:
    b = db.scalar(select(EnergyBaseline).where(EnergyBaseline.id == baseline_id, EnergyBaseline.tenant_id == tenant_id))
    if b is None:
        raise LookupError("baseline not found")
    if b.status != "validated":
        raise ValueError(f"only a validated baseline can be approved (status={b.status})")
    if enforce_sod and b.created_by == approver:
        raise SeparationOfDuties("separation_of_duties")
    for old in db.scalars(select(EnergyBaseline).where(EnergyBaseline.tenant_id == tenant_id, EnergyBaseline.enpi_id == b.enpi_id,
                                                       EnergyBaseline.status == "approved")):
        old.status = "superseded"
    b.status, b.approved_by, b.approved_at = "approved", approver, datetime.now(timezone.utc)
    db.commit()
    return b
