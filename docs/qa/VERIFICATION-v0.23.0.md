# v0.23.0 integration verification

## Scope

This integration ports the v0.23.0 Nemo feature set onto the current `main` branch without importing the earlier broad cleanup commit.

Included changes:
- Energy-flow migration `0016_energy_flow`.
- EnPI indicator models and API updates.
- ISO 50006 register API updates.
- Frontend indicator and register pages.
- Backend regression tests for energy flows, indicators, registers, and RLS coverage.
- Dedicated full-verification workflow at `.github/workflows/verify-v0.23.0-full.yml`.

## Required checks

- Backend test suite with SQLite.
- Backend test suite with PostgreSQL 16.
- Frontend dependency install and production build.

The integration branch must pass the required checks before merging into `main`.
