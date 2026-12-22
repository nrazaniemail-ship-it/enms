# Pilot Playbook (6 months)

Contents: 1 Pre-pilot agreement · 2 Month-by-month checklists · 3 Value ledger · 4 Sales & replication · 5 Risks

## 1. Pre-pilot agreement (before data access)
Written agreement covering: scope (unit, carriers, period), data access method and network constraints, confidentiality/NDA, data ownership and hosting location, ownership of derived results and models, publication/case-study rights, named champion, response-time commitments for data requests, success criteria, exit terms.

## 2. Month-by-month checklists
**Month 1 — scope**
- Site walk; carrier inventory with meter list (existing/missing, accuracy class).
- Pareto of consumption from bills (12–24 months) → 3–5 SEUs.
- Data availability matrix: source, owner, format, interval, history, access method, quality.
- Select one unit; define boundary; list required production variables.
- Deliver: scope memo + data request list + draft success metrics.

**Month 2 — data**
- Excel templates (production, heats, utilities, bills) → import with validation.
- Time-series DB live; first connectors (Modbus/OPC UA) on one or two key tags.
- Reconcile totals with utility bills (±2–3 % target; investigate gaps).
- Deliver: data health report + first raw-data explorer.

**Month 3 — baseline/indicators**
- Exploratory analysis; baseline model; EnPI definitions; dashboard v1.
- Validation workshop with plant engineers; log their corrections.
- Deliver: signed-off EnB v1 and EnPI sheet.

**Month 4 — action**
- Opportunity workshop; register with estimated savings, cost, payback.
- Alert rules + notification channel (SMS/Telegram/email/WhatsApp as feasible); auto monthly report.
- Deliver: action plan with owners and first implemented actions.

**Month 5 — verification/audit**
- M&V plan per implemented action; compute verified savings with uncertainty.
- Internal audit checklist run; document control populated.
- Deliver: M&V report + audit findings.

**Month 6 — valuation**
- Economic valuation: verified + run-rate annualized savings, avoided penalties, avoided demand charges, CO₂e; ROI/payback vs platform cost; sensitivity on tariffs.
- Customer testimonial/consent, case study (with approved numbers).
- Package replication kit: connector configs, model template, dashboard pack, onboarding checklist.

## 3. Value ledger
Columns: opportunity, mechanism, status (identified/validated/implemented/verified), energy (kWh/GJ), cost (Rial/mo), CO₂e, confidence, evidence link, owner. Review weekly with the champion; show running totals from week 1 (even if only "identified").

## 4. Sales and replication
- Lead with Rial/month verified savings and payback; technical metrics support.
- One-page case study + 3-minute demo on the customer's own data.
- Pricing models to consider: per-site subscription, per-tonne, shared-savings (needs strong M&V and contracts).
- Replication: standard unit templates (EAF, reheating furnace, rolling mill, ASU, DRI), connector library, onboarding in ≤4–6 weeks target.

## 5. Common pilot risks
Data not arriving (no champion) · poor meter coverage · production data in unstructured files · sensor drift · plant politics around "exposing" inefficiency · scope creep to the whole plant · overfitting baselines · gas curtailment/outages distorting baseline · customer IT security blocking connections.
Mitigation: champion + agreement, start with Excel, narrow scope, validation workshops, event tagging, on-prem/edge option.
