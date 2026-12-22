"""Baseline statistics for ISO 50006:2023 (energy baselines, normalization, EnPI evaluation).

Conventions: target (energy) and drivers (relevant variables) are in consistent, caller-defined units
(e.g. m3/day vs t/day). Acceptance thresholds are PROJECT POLICY (orientation values from common practice such as
ASHRAE Guideline 14 / IPMVP), not numbers prescribed by ISO 50006. They live in AcceptancePolicy so they stay editable.
"""
from dataclasses import dataclass, field
from math import sqrt

import numpy as np
import pandas as pd
import statsmodels.api as sm
from statsmodels.stats.outliers_influence import variance_inflation_factor
from statsmodels.stats.stattools import durbin_watson


@dataclass(frozen=True)
class AcceptancePolicy:
    granularity: str = "daily"
    min_obs_total: int = 20
    min_obs_per_driver: int = 10
    r2_min: float = 0.75
    cv_rmse_max: float = 0.25
    nmbe_abs_max: float = 0.10          # applies to hold-out validation (in-sample NMBE is ~0 for OLS)
    p_value_max: float = 0.05
    vif_max: float = 10.0
    dw_range: tuple = (1.0, 3.0)


POLICIES = {  # orientation values; tune per process and document the decision
    "monthly": AcceptancePolicy("monthly", 12, 4, 0.75, 0.15, 0.05),
    "daily": AcceptancePolicy("daily", 28, 10, 0.75, 0.25, 0.10),
    "per_batch": AcceptancePolicy("per_batch", 60, 15, 0.60, 0.30, 0.10),
}


@dataclass
class FitResult:
    target: str
    drivers: list[str]
    n: int
    dropped_rows: int
    coef: dict[str, float]
    std_err: dict[str, float]
    p_values: dict[str, float]
    r2: float
    adj_r2: float
    rmse: float
    cv_rmse: float
    nmbe: float
    vif: dict[str, float]
    durbin_watson: float
    influential: list = field(default_factory=list)   # index labels with Cook's D > 4/n
    _results: object = None
    _ybar: float = 0.0

    def predict_point(self, x: dict[str, float]) -> float:
        return self.coef["const"] + sum(self.coef[d] * x[d] for d in self.drivers)


def fit_baseline(df: pd.DataFrame, target: str, drivers: list[str]) -> FitResult:
    """OLS multiple linear regression of target on drivers (with intercept = fixed/base load)."""
    cols = [target, *drivers]
    work = df[cols].replace([np.inf, -np.inf], np.nan).dropna()
    dropped = len(df) - len(work)
    y = work[target].astype(float)
    X = sm.add_constant(work[drivers].astype(float), has_constant="add")
    res = sm.OLS(y, X).fit()
    n, p = len(work), X.shape[1]
    resid = res.resid
    ybar = float(y.mean())
    rmse = sqrt(float((resid ** 2).sum()) / max(n - p, 1))
    vif = {}
    if len(drivers) >= 2:
        vif = {d: float(variance_inflation_factor(X.values, i)) for i, d in enumerate(X.columns) if d != "const"}
    cook = res.get_influence().cooks_distance[0]
    infl = [idx for idx, c in zip(work.index, cook) if c > 4 / n]
    return FitResult(target, list(drivers), n, dropped, {k: float(v) for k, v in res.params.items()},
                     {k: float(v) for k, v in res.bse.items()}, {k: float(v) for k, v in res.pvalues.items()},
                     float(res.rsquared), float(res.rsquared_adj), rmse, rmse / ybar,
                     float(resid.sum()) / (max(n - p, 1) * ybar), vif, float(durbin_watson(resid)), infl, res, ybar)


def predict(fit: FitResult, df: pd.DataFrame, alpha: float = 0.05) -> pd.DataFrame:
    """Expected energy with mean-response confidence band and observation prediction band."""
    X = sm.add_constant(df[fit.drivers].astype(float), has_constant="add")
    return fit._results.get_prediction(X).summary_frame(alpha=alpha)


def validate_holdout(fit: FitResult, df: pd.DataFrame) -> dict[str, float]:
    """CV(RMSE) and NMBE of the baseline model on data NOT used to fit it (ISO 50006 model validation)."""
    pr = predict(fit, df)["mean"]
    y = df[fit.target].astype(float)
    resid = y - pr
    n, p = len(df), len(fit.coef)
    ybar = float(y.mean())
    return {"n": n, "cv_rmse": sqrt(float((resid ** 2).sum()) / max(n - p, 1)) / ybar,
            "nmbe": float(resid.sum()) / (max(n - p, 1) * ybar)}


@dataclass(frozen=True)
class Check:
    code: str
    passed: bool
    value: float | None
    limit: float | str | None
    severity: str  # block | warn


def check_acceptance(fit: FitResult, policy: AcceptancePolicy, holdout: dict | None = None) -> list[Check]:
    k = len(fit.drivers)
    c = [Check("N_OBS", fit.n >= max(policy.min_obs_total, policy.min_obs_per_driver * k), fit.n,
               max(policy.min_obs_total, policy.min_obs_per_driver * k), "block"),
         Check("R2", fit.adj_r2 >= policy.r2_min, fit.adj_r2, policy.r2_min, "block"),
         Check("CV_RMSE", fit.cv_rmse <= policy.cv_rmse_max, fit.cv_rmse, policy.cv_rmse_max, "block")]
    for d in fit.drivers:
        c.append(Check(f"DRIVER_SIGNIFICANT:{d}", fit.p_values[d] <= policy.p_value_max, fit.p_values[d],
                       policy.p_value_max, "block"))
    for d, v in fit.vif.items():
        c.append(Check(f"VIF:{d}", v <= policy.vif_max, v, policy.vif_max, "block"))
    c.append(Check("DURBIN_WATSON", policy.dw_range[0] <= fit.durbin_watson <= policy.dw_range[1], fit.durbin_watson,
                   f"{policy.dw_range[0]}..{policy.dw_range[1]}", "warn"))
    if holdout:
        c.append(Check("HOLDOUT_NMBE", abs(holdout["nmbe"]) <= policy.nmbe_abs_max, holdout["nmbe"],
                       policy.nmbe_abs_max, "warn"))
        c.append(Check("HOLDOUT_CV_RMSE", holdout["cv_rmse"] <= policy.cv_rmse_max * 1.25, holdout["cv_rmse"],
                       policy.cv_rmse_max * 1.25, "warn"))
    return c


def is_accepted(checks: list[Check]) -> bool:
    return all(ch.passed for ch in checks if ch.severity == "block")


def normalized_energy(fit: FitResult, actual: float, x_actual: dict[str, float], x_ref: dict[str, float]) -> float:
    """Energy that would have been used under reference conditions: actual - f(x_actual) + f(x_ref).
    Removes the effect of relevant variables so periods become comparable (ISO 50006 normalization)."""
    return actual - fit.predict_point(x_actual) + fit.predict_point(x_ref)


def performance_change(fit: FitResult, actual: float, x_actual: dict[str, float], alpha: float = 0.05) -> dict:
    """Baseline-expected minus actual under the reporting conditions (positive = better than baseline),
    with a prediction interval so the result is never a falsely precise single number."""
    row = pd.DataFrame([x_actual])
    pr = predict(fit, row, alpha).iloc[0]
    return {"expected": float(pr["mean"]), "actual": actual, "change": float(pr["mean"]) - actual,
            "change_pct": (float(pr["mean"]) - actual) / float(pr["mean"]),
            "low": float(pr["obs_ci_lower"]) - actual, "high": float(pr["obs_ci_upper"]) - actual}


def cusum(residuals: list[float]) -> list[float]:
    """Cumulative sum of (expected - actual) style residuals to reveal persistent drift."""
    return list(np.cumsum(residuals))
