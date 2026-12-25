"""Non-routine events (outages, curtailment, strikes, scrap-quality shock): recorded, approved, applied transparently."""
from dataclasses import dataclass
from datetime import date

import pandas as pd


@dataclass(frozen=True)
class NonRoutineEvent:
    kind: str                 # e.g. gas_curtailment, outage, strike, equipment_change
    start: date
    end: date
    handling: str             # 'exclude' (drop rows) or 'adjust' (add adjustment to target)
    adjustment: float = 0.0   # in target units per day, used when handling == 'adjust'
    approved_by: str | None = None
    note: str = ""
    event_id: int | None = None


def apply_events(df: pd.DataFrame, target: str, events: list[NonRoutineEvent]) -> tuple[pd.DataFrame, list[dict]]:
    """Return (adjusted dataframe, audit log). Only APPROVED events are applied; others are reported as pending."""
    out = df.copy()
    log = []
    for ev in events:
        mask = (out.index >= pd.Timestamp(ev.start)) & (out.index <= pd.Timestamp(ev.end))
        if ev.approved_by is None:
            log.append({"event_id": ev.event_id, "kind": ev.kind, "status": "pending_approval", "rows": int(mask.sum())})
            continue
        n = int(mask.sum())
        if ev.handling == "exclude":
            out = out.loc[~mask]
        else:
            out.loc[mask, target] = out.loc[mask, target] + ev.adjustment
        log.append({"event_id": ev.event_id, "kind": ev.kind, "status": "applied", "handling": ev.handling,
                    "adjustment": ev.adjustment if ev.handling == "adjust" else None, "rows": n, "approved_by": ev.approved_by})
    return out, log
