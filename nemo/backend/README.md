# Backend (FastAPI modular monolith)

## Run
```
cd backend
pip install -e ".[dev]"
cp .env.example .env        # set EMP_DATABASE_URL (PostgreSQL in production)
alembic upgrade head
uvicorn app.main:app --reload
pytest
```

## Bill assessment slice (v0.1)
- `POST /v1/bills/documents` — idempotent upload (SHA-256), PDF/PNG/JPG
- `POST /v1/bills` — structured bill (manual entry now, OCR later): validates, then recommends
- `GET  /v1/bills/{id}`
- Bills failing a blocking validation rule are `needs_review` and produce no recommendations.
- Tenant comes from `X-Tenant-ID` header (placeholder until auth + row-level security).
- Tariff-dependent estimates carry their assumptions; verify against current official tariffs.

Not built yet: OCR stage, review UI, gas/water recommendation rules, auth.
