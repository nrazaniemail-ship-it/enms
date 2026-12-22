# Architecture (v0.1)

- **Style:** modular monolith. Modules: bills (`app/api/bills.py`, `app/services`), enpi (`app/enpi`, `app/api/enpi.py`), plans (`app/enms`, `app/process_templates`).
- **Data:** SQLAlchemy 2 models, Alembic migrations (`0001` bills, `0002` ISO 50006 registry). Every table has `tenant_id`; row-level security is planned for PostgreSQL.
- **Analytics:** pandas + statsmodels OLS; acceptance policy is data (`AcceptancePolicy`) stored with each baseline.
- **Ingestion:** Excel/CSV first (template + importer with row-level issues); OPC UA/Modbus adapters are planned behind a connector interface.
- **Traceability:** each computed value should store model version, inputs hash and approver (`enpi_value`, `energy_baseline`).
- **Deployment:** Docker + PostgreSQL, on-prem/air-gapped friendly; no hard dependency on foreign SaaS.
- **Testing:** unit tests with synthetic plants that have known coefficients; identity tests for bill arithmetic; migration test.
