"""Load and apply registered non-routine events (ISO 50006 clause 9) to a dataframe, transparently.

Only APPROVED events change data; pending ones are reported so nobody is surprised; rejected ones are ignored.
Adjustment sign: `adjustment` is ADDED to the target per day (to remove an unusual extra use, enter a negative number)."""
from datetime import date

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.enpi.adjustments import NonRoutineEvent, apply_events
from app.enpi.models import NonRoutineEventRow


def status_of(e: NonRoutineEventRow) -> str:
    return "approved" if e.approved_by else "rejected" if e.rejected_at else "pending"


def apply_registered(db: Session, tenant_id: int, boundary_id: int, df: pd.DataFrame, target: str):
    """-> (adjusted df, log, excluded dates). Considers only events of this boundary that overlap the data's date range."""
    if df.empty:
        return df, [], frozenset()
    lo, hi = df.index.min().date(), df.index.max().date()
    rows = db.scalars(select(NonRoutineEventRow).where(
        NonRoutineEventRow.tenant_id == tenant_id, NonRoutineEventRow.boundary_id == boundary_id,
        NonRoutineEventRow.start_date <= hi, NonRoutineEventRow.end_date >= lo).order_by(NonRoutineEventRow.id)).all()
    events = [NonRoutineEvent(kind=r.kind, start=r.start_date, end=r.end_date, handling=r.handling,
                              adjustment=float(r.adjustment or 0), approved_by=r.approved_by, note=r.note or "", event_id=r.id)
              for r in rows if status_of(r) != "rejected"]
    excluded = frozenset(d for d in df.index
                         for ev in events if ev.approved_by and ev.handling == "exclude" and ev.start <= d.date() <= ev.end)
    adj, log = apply_events(df, target, events)
    return adj, log, excluded
