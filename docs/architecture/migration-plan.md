# Architecture and Engineering Migration Plan

**Status:** Proposed baseline v1.1  
**Principle:** additive, reversible and test-gated migration  
**Product sequencing:** see [Nemo Product Roadmap](../product/product-roadmap.md).

This document defines the technical migration path. Product scope, user outcomes and release acceptance gates are governed by the product roadmap.

## Phase A — Baseline and contracts

- Record current default branch, commit and directory inventory.
- Identify existing API routes, ORM models, Alembic history, settings, tests and bill-assessment behavior.
- Capture prototype screens and current user flows as acceptance references.
- Confirm pilot site, steel route, personas, energy boundary and data readiness.
- Define canonical contracts for tenant, industrial hierarchy, asset, energy carrier, measurement, production event, energy flow, KPI and evidence.
- Establish CI quality gates and API compatibility rules.

**Exit criteria:** reviewed product scope, domain glossary, source-data inventory, architecture decisions and acceptance criteria.

## Phase B — Secure application and master data

- Add React + Vite + TypeScript strict application under apps/web.
- Pin Node and package manager versions and commit one lockfile.
- Add Refine providers and route/resource configuration.
- Establish Ant Design theme tokens, RTL shell, localization and responsive navigation.
- Verify every adopted UI package against actual installed dependency versions, peer dependencies, accessibility and RTL behavior.
- Implement authentication integration, server-side authorization and tenant/site scoping.
- Define organization, site, area, unit, equipment and process-route models.
- Add audit events for privileged and business-critical changes.
- Preserve the existing bill-assessment endpoints and prototypes until replacements pass acceptance.

**Exit criteria:** clean frontend build/typecheck; cross-tenant and cross-site denial tests pass; pilot master data is validated; existing bill workflow regression tests pass.

## Phase C — Industrial data foundation

- Implement meter/tag registry and connector abstraction.
- Add repeatable CSV/XLSX import and background ingestion jobs.
- Define source timestamp, ingestion timestamp, unit, quality, provenance and correction history.
- Add idempotency, duplicate detection, replay and quarantine behavior.
- Align measurements with production events and asset hierarchy.
- Integrate the pilot historian/SCADA/MES sources through adapters.
- Validate time-series storage with representative volume, retention, aggregation, backup and restore tests.

**Exit criteria:** representative steel-plant data is ingested repeatably; invalid units, gaps, stale data and duplicates are detected; every displayed value can be traced to source; queries by site/asset/time range meet pilot performance targets.

## Phase D — Energy accounting and cost

- Implement energy carrier, stream, source, sink and boundary definitions.
- Implement energy balance, reconciliation and loss accounting.
- Preserve distinctions between purchased, generated, recovered, exported and internal-transfer energy.
- Harden bill assessment and tariff/contract mapping.
- Implement cost allocation, demand/peak analysis, budget variance and bill-to-meter reconciliation.
- Add daily operational dashboards and exception queues.

**Exit criteria:** pilot energy balance is within an agreed tolerance or has explainable residuals; bill calculations reconcile under documented tariff rules; at least one exception can be traced to physical and financial impact.

## Phase E — Steel process intelligence

- Implement production context: product, grade, route, heat/batch, shift, throughput and operating state.
- Build the first selected route's process model and event timeline.
- Calculate process-level energy intensity and auxiliary consumption.
- Define valid comparison cohorts and normalization rules.
- Add steel-specific idle, loss and process-driver analysis.
- Show data coverage and confidence with each KPI.

**Exit criteria:** process experts validate the heat/batch or campaign comparison; KPI boundaries reconcile to energy accounting; invalid cross-route comparisons are blocked or clearly qualified.

## Phase F — Performance analytics and EnMS

- Implement versioned EnPI and EnB definitions.
- Add regression, baseline diagnostics, CUSUM/control-chart and anomaly workflows.
- Implement energy review and SEU determination.
- Add edition-aware ISO clause and evidence mapping.
- Implement objectives, targets, action planning, operational control, internal audits and management review.
- Preserve model assumptions, non-routine adjustments and approval history.

**Exit criteria:** a pilot site can complete a traceable energy review; EnPI/EnB results are reproducible; evidence package can be generated with clear gaps and no claim of automatic certification.

## Phase G — Improvement, M&V and decision support

- Connect anomalies and opportunities to business cases and action plans.
- Implement ownership, approvals, budget, milestones and evidence.
- Add measurement and verification plans and persistence checks.
- Add forecasting and scenario simulation only after the relevant data and model validation gates.
- Provide explainable recommendations with source evidence, assumptions and confidence.

**Exit criteria:** at least one opportunity moves from detection to approved action to verified savings; forecast and recommendation performance is benchmarked against transparent baselines.

## Phase H — Enterprise and advanced optimization

- Add portfolio governance, delegated administration and cross-site benchmarking.
- Add carbon/product footprint with governed factors, boundaries and allocation.
- Add renewables, storage, energy flexibility and waste-heat scenarios.
- Integrate external optimization platforms where justified.
- Consider control integration only after a separate safety case, process validation, OT cybersecurity review, operator approval and rollback design.

**Exit criteria:** multi-site isolation is proven; carbon calculations are reproducible; optimization constraints and fallback behavior are tested; enterprise operational readiness is approved.

## Migration safety rules

- No destructive schema changes without a migration and rollback/forward-fix plan.
- No removal of prototype behavior until replacement is accepted.
- No module is declared production-ready based solely on a screen or documentation.
- No tenant-owned query may omit authorization scope.
- No energy KPI is released without unit, boundary, time basis, calculation definition and data-quality status.
- No AI recommendation is released without a validation baseline, explainable inputs and uncertainty handling.
- No critical-equipment control command is enabled without an independently reviewed safety case.
