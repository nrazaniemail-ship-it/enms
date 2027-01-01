# Nemo Product Roadmap

**Status:** Proposed roadmap v1.0  
**Planning basis:** capability and acceptance gates, not calendar promises  
**Initial vertical:** steel supply chain

## 1. Roadmap strategy

Build a trusted daily-use industrial product in layers. Do not start with a large ISO document workflow, a broad AI assistant or a full historian. The sequence is:

**Secure foundation → trusted industrial data → energy accounting and cost → steel process intelligence → performance and EnMS → verified improvement → optimization and enterprise decarbonization.**

ISO data structures, standard editions, evidence links and audit events must be designed from the beginning. Full ISO workflows are delivered after operational data and performance calculations are dependable.

The first pilot must be deliberately narrow: one site, one chosen steel route and a small set of high-value utilities. The selected route should be confirmed with the pilot customer; EAF is a strong candidate only if the target customer has reliable heat-level production and energy data.

## 2. Release sequence

### R0 — Product and architecture baseline
**Outcome:** one agreed product definition and a testable scope.

Deliverables:
- Approve the competitive analysis, capability map and this roadmap.
- Confirm pilot persona, site, process route, energy boundaries and top operational decisions.
- Define glossary and canonical concepts: tenant, site, asset, process route, energy carrier, measurement, production event, EnPI, EnB, opportunity and evidence.
- Define a prioritized data-source inventory and data-readiness assessment.
- Freeze API/domain contracts and architecture decisions.
- Establish quality gates and a release decision process.

Exit gate:
- Signed pilot scope and acceptance criteria.
- Domain and measurement contracts reviewed by energy and process SMEs.
- No unresolved critical ambiguity in energy boundary, unit or ownership.

### R1 — Secure application and master-data foundation
**Outcome:** users can securely work with a consistent plant model.

Deliverables:
- Authentication and tenant membership; server-side authorization and site scoping.
- Audit events for privileged and business-critical changes.
- Organization/site/area/unit/equipment hierarchy.
- Energy carrier, physical quantity, unit and conversion metadata.
- Role-oriented application shell, Persian RTL and English LTR.
- React + Vite + TypeScript foundation using Refine patterns; selectively adopt compatible Ant Design components.
- Preserve the existing bill-assessment vertical slice and prototypes until replacements pass acceptance.

Exit gate:
- Cross-tenant and cross-site authorization tests pass.
- A pilot site's master data can be loaded and validated.
- Frontend lint, typecheck, unit tests and production build pass.
- No UI action exposes data without server-side permission checks.

### R2 — Industrial data platform and data trust
**Outcome:** Nemo can ingest and explain plant measurements.

Deliverables:
- CSV/XLSX imports and repeatable ingestion jobs.
- Meter/tag registry and connector abstraction.
- Historian integration design and first pilot connector; choose based on actual plant source systems.
- Source time, ingestion time, units, quality, provenance, idempotency and correction history.
- Data-quality workbench: missing intervals, duplicates, stale data, invalid units, range/plausibility checks and reconciliation issues.
- Time-series persistence decision based on representative volume, query patterns, retention, backup and recovery tests.
- Production event/time-alignment contract.

Exit gate:
- Representative pilot dataset is ingested repeatably.
- Every displayed value can be traced to source and transformation.
- Data gaps, duplicates, stale values and unit errors are visible.
- Re-import does not create unintended duplicate measurements.
- Restore/replay of an ingestion batch is demonstrated.

### R3 — Energy accounting, utility costs and operational workbench
**Outcome:** plant teams can see where energy goes and what deviations cost.

Deliverables:
- Energy-flow and meter hierarchy.
- Energy balance and reconciliation with explicit boundary and uncertainty.
- Utility consumption by site/area/unit/equipment where data supports it.
- Daily/weekly operational dashboards and exception queue.
- Bill intake and validation hardening; utility accounts, bill lines and tariff mapping.
- Cost allocation, demand/peak analysis, budget variance and bill-to-meter comparison.
- Role-specific notifications and issue assignment.

Exit gate:
- Pilot energy balance closes within agreed tolerance or reports explainable gaps.
- Bill totals and calculated charges reconcile to source documents under documented rules.
- At least one operational exception can be traced from measurement to physical and financial impact.
- Operators/energy managers can complete the agreed daily workflow without spreadsheets for the selected scope.

### R4 — Steel process intelligence
**Outcome:** energy performance is interpreted in the context of actual steel production.

Deliverables:
- Production master data: product, grade, route, heat/batch, shift, throughput and operating state.
- First selected route's process model and event timeline.
- Energy intensity by heat/batch/tonne and process stage where measurements exist.
- Normalized comparison cohorts with explicit grade, charge mix, route and boundary.
- Auxiliary consumption and utility drivers.
- Steel-specific loss and idle-load analysis.
- Data coverage and confidence visible beside each process KPI.

Exit gate:
- A process engineer can compare a valid cohort and explain key differences.
- No cross-route or cross-grade comparison is presented without declared normalization.
- Heat/batch KPIs reconcile to the selected energy boundary and production records.
- Pilot users validate the usefulness of at least three process-level decisions.

### R5 — Energy performance analytics and ISO 50000 core
**Outcome:** Nemo can demonstrate and manage energy performance improvement.

Deliverables:
- EnPI definitions with formula, units, boundaries and influencing variables.
- EnB lifecycle with versioning, regression, model diagnostics and approval.
- Model validation: data sufficiency, residuals, fit statistics, multicollinearity and bias checks as appropriate.
- CUSUM/control-chart and anomaly workflows with explainable rules.
- Energy review and SEU identification.
- Standards register and edition-aware clause/evidence mapping.
- Objectives, targets, action planning, operational control and monitoring.
- Audit program, findings, corrective actions and management-review records.

Exit gate:
- A pilot site can complete a traceable energy review.
- EnPI/EnB calculations can be reproduced from versioned inputs and model definitions.
- Baseline limitations and non-routine adjustments are visible and approved.
- A sample ISO evidence package can be generated without claiming certification.

### R6 — Improvement portfolio and measurement & verification
**Outcome:** identified opportunities become governed projects with verified outcomes.

Deliverables:
- Opportunity register with physical, financial, carbon and operational impact.
- Prioritization by savings, cost, risk, feasibility, confidence and strategic fit.
- Business case, owner, budget, approvals, milestones and action plan.
- Measurement and verification plan; baseline, adjustment, reporting period and evidence.
- Savings realization tracking and persistence checks.
- Links from anomalies and audit findings to improvement actions.
- Portfolio roll-up by site, process and investment category.

Exit gate:
- At least one pilot improvement moves from detection to approved action to verified savings.
- Verification assumptions, adjustments and uncertainty are recorded.
- Realized savings are not counted twice across overlapping actions.

### R7 — Forecasting, scenario optimization and advanced decision support
**Outcome:** Nemo helps users choose better operating and energy decisions.

Deliverables:
- Load, demand, energy-cost and production-context forecasting.
- EAF/route-specific scenario studio where validated data is available.
- Peak-demand and tariff scenario planning.
- Energy flexibility and controllable-load inventory.
- Waste-heat recovery opportunity model.
- Explainable recommendations with source evidence, assumptions, confidence and expected impact.
- Human-in-the-loop approval and operator feedback.

Exit gate:
- Forecasts are benchmarked against transparent baselines.
- Recommendations are evaluated retrospectively and in shadow mode before operational use.
- Constraints, uncertainty and model limitations are explicit.
- No command is sent to critical equipment through this release.

### R8 — Enterprise, carbon and controlled optimization
**Outcome:** Nemo scales across sites and supports broader decarbonization decisions.

Deliverables:
- Enterprise portfolio, delegated administration and cross-site benchmarking.
- Energy procurement scenarios, contracts and risk exposure.
- Scope 1/2 energy emissions and product-carbon calculation with governed factors and allocation.
- Renewable generation, storage and microgrid scenarios.
- Multi-site EnMS governance and common-system support where applicable.
- Controlled integration with external optimization/control platforms.
- Optional constrained control only after a separate safety case, OT cybersecurity review, validated process model, operator approval and rollback design.

Exit gate:
- Multi-site data and permission isolation are proven.
- Emission factors, boundaries and allocation policies are versioned.
- Optimization has documented safety constraints, operator accountability and fallback behavior.
- Enterprise recovery, performance and support objectives are tested.

## 3. Priority stack

| Priority | Workstream | Release target | Rationale |
|---|---|---|---|
| P0 | Identity, tenant isolation, audit, industrial hierarchy | R1 | Foundational risk and multi-site readiness |
| P0 | Measurement contracts, data quality, provenance, time alignment | R2 | Trust prerequisite for every KPI |
| P0 | Energy balance and explicit boundaries | R3 | Establishes credible energy accounting |
| P0 | Steel production context and first-route intelligence | R4 | Primary product differentiation |
| P1 | Bills, tariffs, cost allocation and peak demand | R3 | Makes deviations economically actionable |
| P1 | EnPI/EnB, diagnostics, energy review and SEUs | R5 | Core performance management and ISO support |
| P1 | Opportunity/action/M&V lifecycle | R6 | Converts insight into verified value |
| P2 | Forecasting, scenarios, flexibility and heat recovery | R7 | Higher-value decision support |
| P2 | Carbon/product footprint and enterprise portfolio | R8 | Scale and decarbonization |
| P3 | AI assistant and constrained optimization | R7–R8 | Only after trust, validation and safety gates |

## 4. Cross-cutting engineering tracks

These tracks run through every release and are not postponed to a final hardening phase:

- **Security:** authentication, authorization, tenant isolation, secrets, file security, least privilege and threat modeling.
- **Data governance:** ownership, quality rules, retention, provenance, correction and auditability.
- **Reliability:** idempotent ingestion, retry/replay, backup, restore and recovery.
- **Observability:** structured logs, metrics, tracing, health/readiness and actionable alerts.
- **UX and accessibility:** RTL/LTR, responsive workflows, role-oriented navigation, keyboard accessibility and clear data-quality states.
- **Testing:** domain tests, API contracts, integration tests, migration tests, security tests and end-to-end pilot scenarios.
- **Documentation:** ADRs, runbooks, data dictionaries, calculation definitions and release notes.
- **Standards maintenance:** edition-aware clause maps and periodic standards review.

## 5. Product success measures

Establish baselines during R0/R1; targets are set with the pilot rather than invented centrally.

| Dimension | Measure |
|---|---|
| Data trust | Measurement completeness, freshness, invalid-unit rate, duplicate rate, source traceability |
| Operational adoption | Active plant users, daily workflow completion, time to identify and assign an exception |
| Energy accounting | Reconciliation gap and percentage of energy use allocated to a known boundary |
| Steel intelligence | Share of heats/batches with valid production context; coverage of key process-energy drivers |
| Performance analytics | Percentage of EnPIs with approved boundary, valid model and current data |
| Financial value | Cost variance explained; validated opportunity pipeline; verified savings |
| EnMS readiness | Applicable requirements with current evidence; overdue actions; audit finding closure |
| Reliability | Ingestion success, recovery time, failed job rate and service availability |
| Safety | Recommendations accepted/rejected with reasons; zero unapproved control commands |

## 6. Governance and roadmap change control

- Reprioritize at each release gate using pilot evidence, not feature volume.
- Do not promote a capability to production-ready based only on documentation or UI.
- Changes to energy boundaries, KPI formulas, allocation rules and baseline models require versioning and review.
- New process routes are added through configuration and domain extensions, not copied hard-coded workflows.
- A new connector is prioritized by pilot value, data availability, maintainability and security.
- AI and optimization scope must not bypass data-quality, model-validation or safety gates.

## 7. First pilot recommendation

Start with one steel plant and one process route. Select the route only after confirming:
1. available meter and process data;
2. reliable production identifiers and timestamps;
3. a clear energy boundary;
4. an accountable energy/process owner;
5. a measurable daily decision and an improvement use case.

If the pilot is EAF, prioritize heat-level electricity, charge mix, tap weight, power-on/tap-to-tap timing, oxygen/gas/electrode context and peak demand. If those data are not available, select the route with the strongest data readiness rather than forcing an EAF-first implementation.
