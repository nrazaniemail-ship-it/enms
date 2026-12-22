"""Excel/CSV importer for the plant daily-data template (first-class ingestion path).
Returns clean data plus a row-level issue report; nothing is silently fixed."""
from dataclasses import dataclass
from datetime import date, datetime

import pandas as pd

from app.enpi.adjustments import NonRoutineEvent
from app.enpi.template_spec import (DAILY_SHEET, EVENT_KINDS, EVENTS_SHEET, HEADER_TO_CODE, NOTE_COL, REQUIRED,
                                    SAMPLE_MARK)
from app.services.jalali import jalali_to_date, normalize_digits

NON_NEGATIVE = {"slab_t", "plate_t", "hold_h", "mill_idle_h", "mill_run_h", "passes_avg", "thickness_mm_avg",
                "gas_m3", "elec_kwh"}


@dataclass(frozen=True)
class Issue:
    row: int
    column: str
    code: str
    message: str


def _to_date(v) -> date | None:
    if v is None or (isinstance(v, float) and pd.isna(v)) or v is pd.NaT:
        return None
    if isinstance(v, (datetime, pd.Timestamp)):
        return v.date()
    if isinstance(v, date):
        return v
    s = normalize_digits(str(v)).strip()
    try:
        y = int(s.replace("-", "/").split("/")[0])
        if y > 1700:  # Gregorian ISO text
            return pd.Timestamp(s).date()
        return jalali_to_date(s)
    except Exception:
        return None


def _to_num(v) -> float | None:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = normalize_digits(str(v)).replace("٬", "").replace(",", "").replace("٫", ".").strip()
    if s == "":
        return None
    return float(s)


def read_daily(source, sheet: str = DAILY_SHEET) -> tuple[pd.DataFrame, list[Issue]]:
    raw = pd.read_excel(source, sheet_name=sheet, dtype=object) if not str(source).lower().endswith(".csv") \
        else pd.read_csv(source, dtype=object)
    raw.columns = [str(c).strip() for c in raw.columns]
    issues: list[Issue] = []
    missing = [h for h in REQUIRED if h not in raw.columns]
    if missing:
        return pd.DataFrame(), [Issue(1, h, "MISSING_COLUMN", f"ستون الزامی «{h}» پیدا نشد") for h in missing]
    rows, seen = [], set()
    for i, rec in raw.iterrows():
        xl_row = i + 2
        note = str(rec.get(NOTE_COL, "") or "")
        if SAMPLE_MARK in note:
            continue                                      # example row from the template
        if all(pd.isna(rec.get(h)) for h in HEADER_TO_CODE):
            continue                                      # fully blank line
        d = _to_date(rec.get("تاریخ (شمسی)"))
        if d is None:
            issues.append(Issue(xl_row, "تاریخ (شمسی)", "BAD_DATE", "تاریخ نامعتبر یا خالی"))
            continue
        if d in seen:
            issues.append(Issue(xl_row, "تاریخ (شمسی)", "DUPLICATE_DATE", f"تاریخ تکراری {d}"))
            continue
        seen.add(d)
        out = {"date": pd.Timestamp(d)}
        ok = True
        for header, code in HEADER_TO_CODE.items():
            if code == "date" or header not in raw.columns:
                continue
            try:
                v = _to_num(rec.get(header))
            except ValueError:
                issues.append(Issue(xl_row, header, "NOT_NUMERIC", "مقدار عددی نیست"))
                v = None
            if v is not None and code in NON_NEGATIVE and v < 0:
                issues.append(Issue(xl_row, header, "NEGATIVE", "مقدار منفی مجاز نیست"))
                v = None
            if v is None and header in REQUIRED:
                issues.append(Issue(xl_row, header, "MISSING_VALUE", "مقدار الزامی خالی است"))
                ok = False
            out[code] = v
        if ok:
            rows.append(out)
    df = pd.DataFrame(rows).set_index("date").sort_index() if rows else pd.DataFrame()
    return df, issues


def read_events(source, sheet: str = EVENTS_SHEET) -> list[NonRoutineEvent]:
    try:
        raw = pd.read_excel(source, sheet_name=sheet, dtype=object)
    except ValueError:
        return []
    events = []
    for _, r in raw.iterrows():
        s, e = _to_date(r.get("تاریخ شروع (شمسی)")), _to_date(r.get("تاریخ پایان (شمسی)"))
        if s is None or e is None or SAMPLE_MARK in str(r.get("شرح", "")):
            continue
        kind = str(r.get("نوع رویداد") or "سایر")
        by = r.get("تأییدکننده")
        events.append(NonRoutineEvent(kind if kind in EVENT_KINDS else "سایر", s, e, "exclude",
                                      approved_by=None if pd.isna(by) else str(by), note=str(r.get("شرح") or "")))
    return events
