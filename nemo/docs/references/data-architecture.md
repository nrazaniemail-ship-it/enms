# Data Architecture & Analytics Reference

Contents: 1 Core entities · 2 Time-series design · 3 Ingestion · 4 Data quality · 5 Baseline modelling · 6 Deviation & M&V · 7 Dashboards · 8 Testing

## 1. Core entities (relational)
- tenant, user, role
- site, area, unit, equipment (ISA-95 hierarchy; `parent_id`)
- energy_carrier (code, native_unit, reference_conditions, default_calorific_value)
- conversion_factor (carrier, factor_type [LHV/HHV/CO2/primary], value, valid_from, valid_to, source)
- meter (carrier, unit_id, type [cumulative/instantaneous], multiplier, rollover_value, installed_at, replaced_at)
- tag (source_system, address, meter_id, scaling, sampling_interval)
- seu (unit/equipment link, rationale, % of total consumption, owner, relevant_variables)
- relevant_variable / driver (name, unit, source, type [production/weather/mix/other])
- production_batch (unit, start, end, product, grade, tonnage, charge_mix JSON, heat_id)
- event (type [outage, curtailment, maintenance, non-routine], start, end, impact_notes, approved_by)
- tariff (version, components JSON, valid_from/to), currency_rate
- baseline (EnB: period, model_type, coefficients, metrics, status [draft/validated/approved], version)
- enpi (definition, formula/model_ref, boundary, unit, target)
- opportunity / action (estimated saving, cost, payback, owner, status, due date, M&V ref)
- mv_plan / mv_result
- audit_log (who/what/when/before/after)

## 2. Time-series design (TimescaleDB)
- `measurement(time timestamptz, tag_id, value double precision, quality smallint, ingest_id)` hypertable, partitioned by time (+ tag space if large); store UTC.
- Raw → 1-min/15-min/hourly/daily **continuous aggregates**; compression after N days; retention policy per tenant contract.
- Convert cumulative counters to interval consumption in a derived table with: rollover handling, reset detection, negative delta rejection, gap fill policy (flag, don't silently interpolate).
- Align energy intervals to production intervals (heats, shifts, days). For batch processes (EAF) compute **per-heat** energy by integrating between heat start/end, and also keep daily totals.

## 3. Ingestion
- Adapter interface: `discover()`, `read(range)`, `subscribe()`, health status.
- **Phase 1**: Excel/CSV templates with column mapping UI, validation report (row-level errors), idempotency by file hash + row key.
- **Phase 2**: Modbus (pymodbus), OPC UA (asyncua), historian exports; MQTT optional.
- Edge agent (optional): buffer to local SQLite/queue, retry with backoff, signed uploads; supports air-gapped sites.
- Capture lineage: source, file/tag, ingest time, operator, transformation version.

## 4. Data quality
Flags: missing, stale (frozen value), out-of-range, spike, negative delta, meter replaced, manual override. Dashboard shows a *data health score* per unit/carrier. Never delete raw; corrections are versioned overlays with reason and approver.

## 5. Baseline modelling workflow
1. Define boundary (unit, carriers) and period (≥12 months ideal; minimum several weeks for pilot-demo, labelled "preliminary").
2. Choose granularity (per-heat, daily, weekly, monthly) matching process; avoid tiny samples.
3. Candidate drivers → exploratory plots, correlations, VIF.
4. OLS multiple regression (statsmodels); optionally piecewise/segmented for steady vs idle loads.
5. Report: coefficients ± CI, R², adj R², CV(RMSE), NMBE, p-values, residual diagnostics (normality, heteroscedasticity, autocorrelation – Durbin–Watson).
6. Acceptance guidance (orientation, adopt ASHRAE Guideline 14 style thresholds and state which): monthly CV(RMSE) ≲ 15 %, hourly/daily ≲ 30 %, NMBE ≲ ±5 % (monthly) — tune per process; always have plant engineers sanity-check signs and magnitudes of coefficients (e.g., more HBI → more kWh/t).
7. Version baseline; approval workflow; document relevant-variable changes and re-baselining triggers (major equipment change, product shift).

EnPI forms:
- Ratio: `E / production` (kWh/t)
- Model-based: `E_actual / E_expected(driver values)` and `E_expected − E_actual`
- Statistical alarm: standardized residual, CUSUM

## 6. Deviation detection and M&V
- CUSUM of (actual − expected); alarm when |CUSUM| crosses threshold or slope persists over N periods.
- Alert payload: unit, period, magnitude, estimated cost (Rial), probable causes (drivers out of range), suggested checks, owner.
- M&V: define measurement boundary, adjustments, baseline-period vs reporting-period; savings = adjusted baseline − actual; give uncertainty (fractional savings uncertainty, ASHRAE 14 / IPMVP Annex); IPMVP options A (key-parameter), B (retrofit isolation), C (whole facility), D (calibrated simulation). Document the chosen option in `mv_plan`.

## 7. Dashboard minimum set (Month 3–4)
- Live: kW, kVAr/PF, gas flow, O₂ flow; current heat/batch state.
- Daily/shift: kWh, Nm³, per-tonne indicators vs expected; cost per tonne.
- Trend: EnPI vs baseline with CUSUM; top deviations; data health.
- Executive: monthly cost, savings (identified/validated/realized), CO₂e, action status.
Each widget names its user and decision.

## 8. Testing
- Synthetic generators for EAF heat cycles and rolling campaigns with known coefficients to test the baseline engine (recover coefficients within tolerance).
- Property tests for unit conversions, counter rollover, timezone/DST.
- Golden datasets from the pilot (anonymized) for regression tests.
