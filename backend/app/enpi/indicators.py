"""The three EnPI forms of ISO 50006 clause 6, side by side, per week or month.

 simple_ratio       actual energy / denominator (e.g. m3 gas per tonne). For COMMUNICATION: it moves with load
                    because part of the energy is fixed, so it can rise when nothing got worse.
 expected_ratio     what the APPROVED baseline model predicts for the same days, divided by the same denominator.
 performance_index  actual / expected. 1.0 = as the model expects, < 1 = less energy than expected (better).
                    This is the model-adjusted measure that should be used to judge performance.

Every ratio is a ratio of SUMS over the period (never the mean of daily ratios) and uses exactly the same days in the
numerator and the denominator: a day missing any needed value is dropped everywhere and counted in `skipped_rows`."""
import pandas as pd
import numpy as np

NOTES = ["simple ratio = sum(actual) / sum(denominator) over the period, not the average of daily ratios",
         "performance index = sum(actual) / sum(expected by the approved model); below 1 means less energy than expected",
         "a period with fewer days than its calendar length is flagged `partial`: do not compare it with full periods",
         "values outside the baseline's operating range are not detected"]


def _div(a: float, b: float):
    return float(a / b) if b > 0 else None


def indicators(coefficients: dict, target: str, drivers: list[str], denominator: str, df: pd.DataFrame, period: str) -> dict:
    if period not in ("week", "month"):
        raise ValueError("period must be week or month")
    cols = list(dict.fromkeys([target, *drivers, denominator]))
    work = df[cols].replace([np.inf, -np.inf], np.nan)
    data = work.dropna().sort_index()
    skipped = len(work) - len(data)
    if data.empty:
        raise ValueError("no complete rows")
    expected = coefficients["const"]["coef"] + sum(coefficients[d]["coef"] * data[d] for d in drivers)
    f = pd.DataFrame({"actual": data[target], "expected": expected, "denom": data[denominator]})
    freq = "W-SUN" if period == "week" else "M"                           # weeks run Monday..Sunday
    g = f.groupby(f.index.to_period(freq)).agg(actual=("actual", "sum"), expected=("expected", "sum"),
                                               denom=("denom", "sum"), days=("actual", "size"))
    rows = []
    for p, r in g.iterrows():
        full = 7 if period == "week" else p.days_in_month
        rows.append(dict(period=str(p), start=str(p.start_time.date()), end=str(p.end_time.date()), days=int(r.days),
                         partial=bool(r.days < full), actual=float(r.actual), expected=float(r.expected), denominator=float(r.denom),
                         simple_ratio=_div(r.actual, r.denom), expected_ratio=_div(r.expected, r.denom),
                         performance_index=_div(r.actual, r.expected)))
    a, e, d = float(f.actual.sum()), float(f.expected.sum()), float(f.denom.sum())
    return dict(target=target, denominator=denominator, period=period, days=int(len(f)), skipped_rows=int(skipped), rows=rows,
                totals=dict(actual=a, expected=e, denominator=d, simple_ratio=_div(a, d), expected_ratio=_div(e, d),
                            performance_index=_div(a, e)), notes=NOTES)
