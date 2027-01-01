# Nemo Architecture & Foundation

**Status:** Proposed baseline v1.1  
**Branch:** `architecture/foundation-v1`  
**Scope:** Architecture, product capability boundaries and incremental delivery; no production runtime migration in this change.

## Purpose

This document set establishes the technical foundation for Nemo: an industrial energy intelligence and management platform initially focused on the steel supply chain and designed to support the ISO 50000 family.

## Decision summary

- Backend: retain FastAPI and evolve it as a modular monolith.
- Frontend: establish React + Vite + TypeScript (strict mode).
- Frontend architecture reference: Refine.
- UI design reference: Ant Design Pro; adopt components only after compatibility checks against the selected React, Vite, TypeScript and Ant Design versions.
- API: versioned REST API described by OpenAPI.
- Persistence: PostgreSQL as the transactional system of record; keep time-series storage behind repository interfaces and validate TimescaleDB before adoption.
- Product strategy: industrial energy intelligence, steel-process depth, ISO-native management and measurable business outcomes.
- Domain: identity/tenancy, industrial structure, energy resources, industrial data, production context, energy accounting, bills/cost, energy performance, steel intelligence, EnMS, improvement/M&V, carbon/resources and optimization.
- Deployment: container-ready, environment-driven configuration.
- Quality: automated tests, lint/type checks, migrations, auditability, data lineage and tenant isolation are release gates.

## Document map

### Product strategy
1. [Competitive analysis and product upgrade strategy](../product/competitive-analysis-and-product-upgrade.md)
2. [Product capability map](../product/product-capability-map.md)
3. [Product roadmap](../product/product-roadmap.md)

### Architecture
1. [Target architecture](target-architecture.md)
2. [Repository structure](repository-structure.md)
3. [Architecture migration plan](migration-plan.md)
4. [ADR 0001 — Modular monolith and frontend foundation](decisions/0001-modular-monolith-and-frontend.md)
5. [Tenant isolation and security baseline](security-and-tenancy.md)
6. [API contract conventions](api-contracts.md)

## Current-state constraints

The repository is a pre-pilot design. The existing HTML prototypes are not a production React application. The backend currently has a bill-assessment vertical slice and a development SQLite default; PostgreSQL/TimescaleDB operation, full identity, tenant isolation, industrial time-series ingestion and the analytics engine must not be described as complete until implemented and tested.

## Non-goals of this foundation phase

- Rewriting all business modules.
- Introducing microservices or Kubernetes by default.
- Claiming ISO certification or automatic conformity.
- Building a complete SCADA/PLC integration layer before the data contracts are agreed.
- Replacing the bill-assessment vertical slice before its behavior and data model are covered by tests.
- Building a general-purpose industrial historian or autonomous process controller.

## Definition of done

The foundation is accepted when the repository has an approved architecture and product decision set, a reproducible frontend/backend development setup, explicit API and domain contracts, secure tenant-scoping design, migration strategy, CI quality gates and a documented incremental path from the prototypes and current backend to the pilot scope.
