# ADR 0001: Modular Monolith and Frontend Foundation

- **Status:** Proposed
- **Date:** 2026-12-16
- **Decision owners:** Nemo product and engineering
- **Scope:** Initial product foundation

## Context

Nemo is a pre-pilot industrial energy-management platform. It needs a coherent domain model, secure multi-organization operation, industrial data integration and ISO 50000 workflows. The current repository contains a FastAPI backend vertical slice and static HTML prototypes. The product is not yet a production React application, and operational PostgreSQL/time-series deployment is not established.

## Decision

1. Retain FastAPI as the backend framework.
2. Evolve backend code as a modular monolith with explicit bounded contexts and inward dependency direction.
3. Establish the production frontend with React, Vite and TypeScript strict mode.
4. Use Refine as the frontend application architecture reference.
5. Use Ant Design Pro as a design and interaction reference, not as an unconditional scaffold or dependency bundle.
6. Adopt UI components only after verifying React, Vite, TypeScript and Ant Design peer dependency compatibility, maintenance status, accessibility, RTL behavior and licensing.
7. Use PostgreSQL as the transactional database. Keep time-series storage behind an interface; adopt TimescaleDB only after a technical validation.
8. Publish versioned REST APIs and generate frontend types/client from OpenAPI.
9. Preserve the existing bill-assessment slice and prototypes during incremental migration.

## Consequences

### Positive
- Lower operational complexity than microservices.
- Clear module boundaries enable independent testing and future extraction if justified.
- Existing backend investment is preserved.
- Frontend can evolve independently against stable API contracts.
- Standards workflows can reuse operational energy data.

### Trade-offs
- Requires discipline to prevent cross-module coupling.
- Modular boundaries need tests and code review.
- Refine and Ant Design Pro are references with different roles; the team must avoid importing incompatible or redundant scaffolds.
- TimescaleDB introduces operational and schema considerations and is not mandatory for the first local development setup.

## Rejected alternatives

- Immediate microservices: disproportionate deployment and observability cost at current maturity.
- Rewriting the backend: loses a working vertical slice without demonstrated benefit.
- Keeping static HTML as production frontend: limits maintainability, typed contracts and feature growth.
- Adopting the entire Ant Design Pro scaffold without review: risks framework/version conflicts and unnecessary application structure.
- Treating TimescaleDB as already operational: not supported by current repository evidence.
