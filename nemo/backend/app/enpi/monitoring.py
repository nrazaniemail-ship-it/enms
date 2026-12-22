"""Monitor actual consumption against an APPROVED baseline model (ISO 50006 clause 10, M&V-style savings).

Sign convention: residual = actual - expected (positive = more energy than the baseline predicts, i.e. overuse);
saving = expected - actual (positive = better than baseline). Energy is in the target's native unit (kWh, m3).
Money is always energy x an explicit, user-supplied price. No tariff is assumed anywhere in this module.
"""
import math
from decimal import Decimal

import numpy as np
import pandas as pd

Z95 = 1.96
SIGMA_ALERT = 3.0     # a single day beyond this many RMSE is out of control (unless a CUSUM episode already covers it)
CUSUM_K = 0.5         # tabular CUSUM reference value, in RMSE units: drifts smaller than ~1 RMSE are tolerated
CUSUM_H = 5.0         # decision interval, in RMSE units (two-sided false-alarm run length is several hundred days on pure noise)


def _irr(energy: float, price: Decimal) -> int:
    return int((Decimal(repr(float(energy))) * price).to_integral_value())


def _cusum_episodes(z: np.ndarray):
    """Tabular CUSUM on standardised residuals. An episode starts after the last zero of the statistic and is
    reported from there to the PEAK of the statistic (the last day that still pushed it up), so it never drags on
    after the deviation has stopped."""
    for sign, name in ((1.0, "over"), (-1.0, "under")):
        c, start, peak_i, peak, hit = 0.0, 0, 0, 0.0, False
        for i, v in enumerate(z):
            prev = c
            c = max(0.0, c + sign * v - CUSUM_K)
            if prev == 0.0 and c > 0.0:
                start, peak_i, peak, hit = i, i, c, False
            if c > peak:
                peak_i, peak = i, c
            hit = hit or c > CUSUM_H
            if hit and (c == 0.0 or i == len(z) - 1):
                yield start, peak_i, name
                hit = False


def monitor(coefficients: dict, rmse: float, target: str, drivers: list[str], df: pd.DataFrame, price: Decimal) -> dict:
    cols = [target, *drivers]
    work = df[cols].replace([np.inf, -np.inf], np.nan)
    data = work.dropna().sort_index()
    skipped = len(work) - len(data)
    if data.empty:
        raise ValueError("no complete rows")
    expected = coefficients["const"]["coef"] + sum(coefficients[d]["coef"] * data[d] for d in drivers)
    resid = (data[target] - expected).to_numpy(float)
    n = len(data)
    saving = float(-resid.sum())
    half = Z95 * rmse * math.sqrt(n)
    low, high = saving - half, saving + half
    verdict = "saving" if low > 0 else "overuse" if high < 0 else "indeterminate"
    exp_total = float(expected.sum())

    alerts, covered = [], np.zeros(n, bool)
    for a, b, direction in sorted(_cusum_episodes(resid / rmse)):
        e = float(resid[a:b + 1].sum())
        covered[a:b + 1] = True
        alerts.append(dict(kind="persistent", direction=direction, start=str(data.index[a].date()),
                           end=str(data.index[b].date()), days=b - a + 1, energy=e, cost_impact_irr=_irr(e, price)))
    for i in np.flatnonzero((np.abs(resid) > SIGMA_ALERT * rmse) & ~covered):
        alerts.append(dict(kind="out_of_control", direction="over" if resid[i] > 0 else "under", start=str(data.index[i].date()),
                           end=str(data.index[i].date()), days=1, energy=float(resid[i]), cost_impact_irr=_irr(float(resid[i]), price)))
    alerts.sort(key=lambda x: x["start"])

    cum = np.cumsum(-resid)
    series = [dict(date=str(d.date()), actual=float(a), expected=float(e), residual=float(r), cusum=float(c))
              for d, a, e, r, c in zip(data.index, data[target], expected, resid, cum)]
    return dict(
        period=[str(data.index.min().date()), str(data.index.max().date())], days=n, skipped_rows=skipped,
        totals=dict(actual=float(data[target].sum()), expected=exp_total, saving=saving, saving_low=low, saving_high=high,
                    saving_pct=saving / exp_total if exp_total else None, verdict=verdict,
                    saving_irr=_irr(saving, price), saving_irr_low=_irr(low, price), saving_irr_high=_irr(high, price)),
        alerts=alerts, series=series,
        assumptions=dict(price_irr_per_unit=str(price), rmse=rmse, sigma_alert=SIGMA_ALERT, cusum_k=CUSUM_K, cusum_h=CUSUM_H,
                         interval="saving ± 1.96 x RMSE x sqrt(days); assumes independent daily errors (check Durbin-Watson)",
                         excludes=["demand charges", "power-factor penalties", "taxes"],
                         non_routine_events_applied=False))
