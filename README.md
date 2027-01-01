# Nemo (نمو) — Energy Management Platform

ISO 50001-based industrial energy management platform, first focus: steel (pilot: hot plate rolling mill).
**Live demo (GitHub Pages, synthetic data):** https://nrazaniemail-ship-it.github.io/energymanagementplatform/

> Version 0.1.0 — pilot-stage source. All numbers in the repository, tests and demo UI are **synthetic**; no customer data.

## What is in here
| Path | Content |
|---|---|
| `backend/` | FastAPI modular monolith, SQLAlchemy 2 + Alembic, 63 tests |
| `backend/app/services/` | Gas and electricity bill validation, multi-period electricity analysis, Jalali parsing |
| `backend/app/enpi/` | ISO 50006:2023 engine: baseline statistics, normalization, data quality, non-routine adjustments, registry tables, Excel importer/template, versioned baseline workflow |
| `backend/app/enms/`, `backend/app/enpi/phases.yaml` | Machine-readable ISO 50001 and ISO 50006 phase plans (exit gates, evidence, clause coverage tests) |
| `backend/app/process_templates/` | Process templates as configuration (hot plate mill) |
| `index.html` | Nemo web app prototype (Persian RTL, synthetic data) served by GitHub Pages |
| `docs/` | Persian phase documents, electricity analysis design, data template (`docs/templates/`) |
| `docker-compose.yml`, `backend/Dockerfile` | On-prem stack (PostgreSQL + backend) |

## Quick start
```bash
make install          # pip install -e "backend[dev]"
make test             # 63 tests
make migrate          # alembic upgrade head (SQLite by default)
make run              # http://localhost:8000/docs
```
Production-like (PostgreSQL):
```bash
echo "NEMO_DB_PASSWORD=change-me" > .env
docker compose up --build
```
Configuration uses environment variables with the `EMP_` prefix (see `backend/.env.example`).

## Main API (v1)
- `POST /v1/bills/documents`, `POST /v1/bills`, `GET /v1/bills/{id}` — bill upload, validation, recommendations
- `GET  /v1/enpi/templates/daily` — plant daily-data Excel template (Persian, RTL)
- `POST /v1/enpi/imports/daily` — validate a filled template (row-level issues)
- `POST /v1/enpi/baselines/fit` — fit and evaluate a baseline without storing
- `POST /v1/enpi/boundaries`, `/definitions`, `/baselines`, `/baselines/{id}/approve` — registry, versioned baselines, approval

## Rules this codebase enforces
- Units are explicit; money is IRR; Gregorian is stored, Jalali text is kept only for display/audit.
- No baseline without production variables; blocking checks (data quality, significance, VIF, sample size) stop acceptance.
- Baselines are versioned and never edited in place; savings are always reported with an interval.
- Acceptance thresholds are project policy (not numbers from ISO 50006) and are stored with each baseline.

## Known limitations (read before deploying)
- **No authentication or row-level security yet.** Tenant comes from the `X-Tenant-ID` header (placeholder). Do not expose to untrusted networks.
- OCR for bill images is not built; bills are entered as structured data or via the validated path.
- Water bills have no rules yet; gas recommendations are partial; electricity rules reflect one regional company's layout.
- Tests run on SQLite; run the suite against PostgreSQL before production.
- Tariffs, rates and regulations in docs/code are working assumptions: verify against official sources.
- The web app is a static prototype with synthetic data; the product UI (React/TypeScript, i18n) is not built yet.

## Data confidentiality
Never commit real customer bills, identifiers or amounts to this repository. Use `backend/tests/synthetic*.py` patterns. A written data-access agreement must exist before touching plant data.

## Next
1. Authentication, RBAC and PostgreSQL row-level security.
2. Run ISO 50006 E2–E4 on real plant daily data (use the Excel template).
3. Product UI (React/TypeScript) on top of the existing API.
