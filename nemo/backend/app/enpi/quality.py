"""Data collection quality checks (ISO 50006 clause 5.6): completeness, validity, flatlines."""
from dataclasses import dataclass

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class QualityReport:
    column: str
    n_expected: int
    completeness: float
    negatives: int
    flatline_max_run: int
    duplicates: int
    passed: bool
    flags: tuple


def assess(df: pd.DataFrame, column: str, expected_rows: int, *, min_completeness: float = 0.95,
           flatline_run: int = 5, allow_negative: bool = False) -> QualityReport:
    s = df[column]
    comp = float(s.notna().sum()) / expected_rows
    neg = 0 if allow_negative else int((s < 0).sum())
    run = best = 0
    prev = None
    for v in s.dropna().tolist():
        run = run + 1 if prev is not None and v == prev else 1
        best, prev = max(best, run), v
    dup = int(df.index.duplicated().sum())
    flags = []
    if comp < min_completeness:
        flags.append("INCOMPLETE")
    if neg:
        flags.append("NEGATIVE_VALUES")
    if best >= flatline_run:
        flags.append("FLATLINE")
    if dup:
        flags.append("DUPLICATE_TIMESTAMPS")
    return QualityReport(column, expected_rows, comp, neg, best, dup, not flags, tuple(flags))
