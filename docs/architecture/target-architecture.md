# Nemo Target Architecture

**Status:** Proposed baseline v1.1

## 1. Architecture principles

1. Industrial workflows first: daily operational value must not be subordinated to compliance paperwork.
2. One governed source of truth for master data, measurements, production context, calculations and evidence.
3. Explicit boundaries: modules own their domain rules and persistence; cross-module access uses application interfaces or published events.
4. Traceability by design: every important measurement, transformation, calculation, recommendation and approval has provenance.
5. Tenant isolation by default: every tenant-owned record is scoped and authorized server-side.
6. Standards are capabilities, not isolated silos: ISO workflows consume shared domain data.
7. Steel-native semantics: heat, batch, grade, route, operating state and energy boundary are explicit domain concepts.
8. Explainable analytics: baselines, EnPIs and savings calculations retain model version, inputs, assumptions and validation results.
9. Integrate before replacing: use existing historians, SCADA, MES and ERP as sources; do not rebuild their general-purpose capabilities.
10. Safety-staged optimization: observation and simulation precede recommendations; closed-loop control requires a separate safety case.

## 2. Logical architecture layers

### 2.1 Experience layer
React, Vite and TypeScript. Refine provides application composition patterns (routing, resources, data providers, auth providers and access control). Ant Design Pro is a design reference, not a requirement to import its entire application scaffold. Use Ant Design components selectively after checking peer dependencies, licensing, maintenance, accessibility and RTL behavior. Provide Persian RTL and English LTR from the beginning.

Provide role-oriented workspaces for plant operations, energy management, process engineering, cost/procurement, improvement portfolio, EnMS/audit and enterprise management. Data-quality state and provenance must be visible in the user experience.

### 2.2 API and application layer
FastAPI routers expose versioned REST resources. Application services implement use cases, transaction boundaries, authorization checks and orchestration. Pydantic schemas define request/response DTOs. OpenAPI is the source for generated TypeScript API types. Long-running imports and calculations use explicit job resources and status.

### 2.3 Domain layer
Pure domain rules and entities for:
- identity, organizations and industrial structure;
- energy resources, flows, meters, tags and measurements;
- production context and steel process routes;
- energy accounting, balances and reconciliation;
- bills, tariffs, contracts and cost allocation;
- EnPI, EnB, energy review and SEUs;
- objectives, operational control and EnMS/ISO workflows;
- improvement opportunities, actions and M&V;
- carbon, resource recovery and optimization scenarios.

Domain code must not depend on FastAPI, SQLAlchemy, protocol SDKs or UI libraries.

### 2.4 Industrial data layer
Own source adapters, import pipelines, normalization, quality checks, provenance, time alignment, event context and time-series access. Support CSV/XLSX in the first usable release and add connectors based on pilot source systems. OPC UA, Modbus, MQTT, SCADA and historian integrations terminate at adapters; domain modules consume normalized measurements, never protocol-specific payloads.

This layer is not intended to become a full general-purpose historian. Integrate with AVEVA PI or other existing historians where present. Keep time-series storage behind an interface; validate volume, retention, aggregation, backup and query patterns before selecting TimescaleDB or another implementation.

### 2.5 Analytics and decision layer
Separate deterministic energy accounting and KPI calculations from predictive services. Version calculation definitions, model parameters and inputs. Add EnPI/EnB diagnostics, regression, CUSUM, anomaly detection and forecasting only with explicit data sufficiency and validation rules. Recommendations must include evidence, assumptions, confidence and estimated impact.

### 2.6 Governance and security layer
Identity, tenant/site scope, permissions, audit history, data retention, standards editions, approval policies and security controls are cross-cutting. Tenant context is derived from authenticated membership, never trusted from a client-supplied header.

## 3. Backend bounded contexts

Initial modular-monolith contexts:
- identity_access
- organizations
- industrial_structure
- energy_resources
- industrial_data
- production_context
- energy_accounting
- bill_assessment
- energy_cost
- energy_performance
- steel_intelligence
- enms_management
- improvement_actions
- measurement_verification
- carbon_resources
- optimization_scenarios
- reporting
- integrations

These are domain ownership boundaries, not a mandate to create microservices. A context may begin small and grow only when its rules justify separate internal layers.

## 4. Frontend feature architecture

Organize by business capability rather than technical file type:

```text
src/
  app/
  routes/
  features/
    organizations/
    industrial-structure/
    data-sources/
    meters/
    data-quality/
    energy-accounting/
    production/
    steel-intelligence/
    bills-and-cost/
    energy-performance/
    energy-review/
    enms/
    actions/
    m-and-v/
    carbon-resources/
    optimization/
    reports/
  shared/
    api/
    auth/
    components/
    hooks/
    i18n/
    layout/
    permissions/
    theme/
    utils/
  assets/
  styles/
```

Feature modules own pages, feature-specific components, hooks and validation. Shared code is promoted only when at least two features genuinely reuse it. Avoid a giant global components folder.

## 5. Industrial and energy domain requirements

### 5.1 Measurement
Measurement records preserve:
- asset/meter/tag and organizational scope;
- observed and normalized value, unit and quantity kind;
- event time and ingestion time;
- source and source record identifier;
- quality/validation status;
- transformation lineage;
- correction history and actor.

Missing, estimated, stale or invalid values must be explicit. A dashboard must not silently treat them as good data.

### 5.2 Energy flows and accounting
Model energy carrier separately from physical quantity. Support electricity, natural gas, fuels, steam, compressed air, oxygen, nitrogen, argon, water and relevant process gases where applicable. Distinguish purchased, generated, recovered, consumed, exported and internally transferred energy to avoid double counting.

Separate energy carriers from process materials/consumables and from losses/emissions. Every flow has a source, sink, boundary, direction, time interval, unit and allocation policy.

### 5.3 Production context and steel routes
Production context must be time-aligned with measurements and include product/grade, route, heat/batch where applicable, throughput, operating state, planned/unplanned downtime and relevant process variables.

EAF, DRI/HBI, BF-BOF, ladle furnace, casting, reheating and rolling are configurable process routes. Avoid hard-coded assumptions that make comparisons across unlike routes or grades appear valid. Comparisons require explicit boundaries, normalization and allocation rules.

### 5.4 Energy performance
Every KPI/EnPI defines formula/version, unit, boundary, time basis, numerator/denominator, influencing variables, normalization method, source coverage and quality threshold. Baselines and savings models retain assumptions, validation diagnostics, non-routine adjustments and approval history.

## 6. ISO 50000 capability model

ISO requirements map to configurable workflows, evidence records, responsibilities, approvals and audit trails. Shared domain data supports energy review, SEU determination, EnPI/EnB, objectives, action plans, operational control, monitoring, internal audit and management review. Keep standard edition, clause mapping and applicability metadata versioned.

Initial standards register should cover ISO 50001:2018/Amd 1:2024, ISO 50006:2023, ISO 50005:2021, ISO 50004:2020, ISO 50002-1:2025 and applicable process audit guidance, ISO 50015:2014 and ISO 50009:2021 where relevant. Standards currency must be periodically reviewed. Nemo supports implementation and evidence; it does not certify conformity.

## 7. Optimization safety model

Optimization capability matures in stages:
1. Monitor and explain.
2. Forecast and simulate.
3. Recommend constrained scenarios.
4. Support operator-approved planning.
5. Consider control integration only after validated process models, OT cybersecurity review, safety case, explicit operator governance and rollback design.

The initial product must not issue autonomous commands to EAF or other critical process equipment.

## 8. Quality attributes

- Security: authenticated identity, server-side authorization, tenant isolation, least privilege and auditable privileged actions.
- Data trust: provenance, quality states, idempotency, correction history and reconciliation.
- Reliability: explicit transaction boundaries and recoverable background jobs.
- Performance: pagination, filtering, bounded queries, indexes and time-series aggregation.
- Observability: structured logs, request IDs, metrics, health/readiness endpoints and error correlation.
- Maintainability: typed contracts, module ownership, ADRs and automated checks.
- Localization: locale-aware numbers, dates, units and RTL/LTR layout.
- Safety: human approval, constrained recommendations and fail-safe behavior for any future operational integration.
