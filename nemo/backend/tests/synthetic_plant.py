"""Synthetic daily data for a hot plate mill with KNOWN coefficients (invented), for engine tests without plant access."""
import numpy as np
import pandas as pd

TRUE_GAS = {"const": 1_500.0, "slab_t": 36.0, "hold_h": 900.0, "charge_temp_c": -3.0}   # m3/day
TRUE_ELEC = {"const": 8_000.0, "plate_t": 85.0, "mill_idle_h": 1_200.0}                  # kWh/day


def plate_mill_daily(n=180, seed=1, start="2025-03-21", gas_factor=1.0, noise=0.02) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    idx = pd.date_range(start, periods=n, freq="D")
    slab = rng.uniform(1_500, 3_500, n)
    df = pd.DataFrame({
        "slab_t": slab,
        "plate_t": slab * rng.uniform(0.93, 0.96, n),
        "hold_h": rng.uniform(0, 6, n),
        "charge_temp_c": rng.normal(300, 80, n).clip(20, 600),
        "mill_idle_h": rng.uniform(0, 5, n),
        "noise_driver": rng.normal(0, 1, n),     # irrelevant on purpose
    }, index=idx)
    g = (TRUE_GAS["const"] + TRUE_GAS["slab_t"] * df.slab_t + TRUE_GAS["hold_h"] * df.hold_h
         + TRUE_GAS["charge_temp_c"] * df.charge_temp_c)
    e = TRUE_ELEC["const"] + TRUE_ELEC["plate_t"] * df.plate_t + TRUE_ELEC["mill_idle_h"] * df.mill_idle_h
    df["gas_m3"] = g * gas_factor * (1 + rng.normal(0, noise, n))
    df["elec_kwh"] = e * (1 + rng.normal(0, noise, n))
    return df
