# Nemo Competitive Analysis and Product Upgrade Strategy

**Status:** Proposed product baseline v1.0  
**Research date:** 2026-12-16  
**Scope:** Publicly documented product capabilities; steel supply chain is the initial vertical.

## 1. Executive conclusion

Nemo should not attempt to reproduce every feature of every industrial energy platform. The strongest product position is the combination of:

1. **Industrial energy intelligence:** trusted, contextualized energy and utility data connected to production.
2. **Steel-process depth:** energy and resource models that understand heats, batches, grades, routes, operating states and steelmaking constraints.
3. **ISO-native management:** a living EnMS in which operational data, risks, objectives, actions, evidence, audits and management review are connected.
4. **Business outcomes:** translate deviations and improvement opportunities into cost, production, carbon and verified savings outcomes.

The recommended product category is **Nemo — Industrial Energy Intelligence & Management Platform**.

The product must be useful to plant teams every day. ISO workflows should be powered by the same trusted operational data, not implemented as a separate document repository.

## 2. Research method and limitations

This is a desk review of publicly available vendor and standards material, not a hands-on product test or a customer reference study. Vendor-published capabilities are treated as product claims, not independently verified performance. Public material does not reliably establish commercial pricing, implementation effort, algorithm quality, customer satisfaction, or performance under a specific steel-plant operating profile.

A formal procurement-grade assessment should add scripted demos, a weighted RFP, reference calls, security reviews, and a pilot using representative Nemo data.

## 3. Competitive landscape

| Product / provider | Competitive segment | Publicly documented strengths | Implication for Nemo |
|---|---|---|---|
| Siemens SIMATIC Energy Manager | Industrial energy management | IT/OT data collection; machine, SCADA, BMS, ERP and MES integration; OPC UA, Modbus TCP and MQTT; production-context KPIs; line/shift/site comparisons; energy, cost and carbon views; ISO 50001 and ISO 50006 support. | Match the fundamentals of connectivity, energy hierarchy, production context, KPI calculation and audit-ready reporting. Differentiate through steel heat/route-level models and integrated improvement governance. |
| Rockwell FactoryTalk Energy Manager | Manufacturing energy monitoring | Energy plant model from site to area, line and machine; energy and production contextualization; WAGES monitoring; dashboards, comparison, reporting and notifications; industrial DataOps foundation. | Make the asset/process hierarchy and production context first-class domain concepts. Support multiple industrial data sources rather than assuming one automation vendor. |
| Schneider Electric EcoStruxure Resource Advisor | Enterprise energy and sustainability | Central portfolio view; utility bill validation; budget tracking; interval data; benchmarking; alarms and drift detection; energy procurement and commodity-risk workflows; efficiency-project management; broader resource and carbon reporting. | Add enterprise roll-ups, bill-to-meter reconciliation, tariff/cost intelligence, budget variance and a governed opportunity portfolio. Do not start with a broad ESG suite. |
| ABB Ability OPTIMAX | Energy orchestration and optimization | Multi-vector energy optimization across electricity, heat, cooling, steam, hydrogen, fuels, renewables and flexible loads; forecasting; monitoring; predictive control and dispatch. | Build Nemo optimization in stages: explainable insight, simulation, planning and only later constrained control. Maintain clear operator approval and safety boundaries. |
| IngSoft InterWatt | EnMS and ISO-oriented energy controlling | ISO 50001/50005 workflows, PDCA, objectives, action plans, EnPIs, regression analysis and monitoring of measure outcomes. | Treat ISO as a connected management system. Every clause, objective and action should reference operational evidence and measured performance. |
| Spacewell Energy | Energy analytics and portfolio management | Consumption analytics, cost analysis, automatic baselines, anomaly detection, forecasting, benchmarking, recommendations, M&V, carbon reporting and integrations. | Provide a coherent analytics-to-action loop: detect, quantify, assign, resolve and verify. Explain model health and confidence rather than showing unexplained AI alerts. |
| AVEVA PI System / PI Server | Industrial data infrastructure (adjacent platform) | High-volume time-series archive, asset framework/contextualization, real-time data access, event context and industrial connectivity. | Integrate with existing historians. Nemo should own energy-domain semantics and analytics, not rebuild a general-purpose historian. |
| Primetals Technologies | Steel-specific energy and process optimization | Steel-plant energy management, demand and price prediction, EAF energy scheduling, peak management, storage and coordination with production and energy supply. | Steel process intelligence is a key differentiator. Model EAF and other routes at heat/process-step level and preserve process constraints. |
| Danieli technology packages | Steel equipment and process control | EAF power and process packages, power-demand control, least-cost charge calculation, electrode optimization, cooling monitoring and plant intelligence/MES. | Connect energy performance to actual process/equipment drivers. Provide vendor-neutral integration and cross-equipment/site energy accounting rather than replacing Level 1/2 automation. |

### 3.1 Competitive capability patterns to adopt

**Industrial data and context**
- Hierarchical asset model from enterprise/site to area, line, process unit and equipment.
- Connectors to meters, PLC/SCADA, BMS, MES, ERP and existing historians.
- Source timestamps, ingestion timestamps, quality state, provenance and correction history.
- Energy and production data aligned on a common time basis.

**Energy management**
- Energy and utility accounting across electricity, gas, fuels, steam, compressed air, water and relevant process media.
- Energy balance, loss visibility, demand and peak monitoring.
- Cost allocation, tariffs, budget variance and bill validation.
- Dashboards and reports by site, area, line, equipment, shift and product.

**Analytics and performance**
- EnPI and EnB lifecycle with documented boundaries and influencing variables.
- Regression and baseline diagnostics; anomaly detection; forecasting; benchmarking.
- Energy savings measurement and verification.
- Alerts prioritized by physical and financial impact.

**Enterprise and improvement**
- Multi-site portfolio, objectives, budgets and projects.
- Action ownership, due dates, approvals, evidence and realized savings.
- Carbon and resource reporting where source data and factors are governed.

**Steel-specific optimization**
- Heat/batch-level energy intensity and process-stage analysis.
- EAF demand/peak management, charge mix and electrode/resource drivers.
- DRI/HBI, BF–BOF, casting, reheating and rolling energy models.
- Utility-system optimization and waste-heat recovery opportunities.

## 4. Nemo target capability model

The product is organized into ten capability domains. They are product boundaries, not a requirement to create ten microservices.

1. **Enterprise and Site Management** — tenants, organizations, plants, areas, units, roles, scopes and portfolio roll-ups.
2. **Industrial Data Platform** — connectors, imports, tags, meters, time series, data quality, lineage, event context and historian integration.
3. **Energy Accounting and Balance** — energy carriers, flows, purchases, generation, recovery, transfers, consumption, allocation and reconciliation.
4. **Production-Contextualized Energy** — routes, products, grades, heats, batches, shifts, throughput, equipment states and downtime.
5. **Energy Performance Analytics** — EnPI, EnB, regression, CUSUM, anomaly detection, forecasting and benchmarking.
6. **Energy Cost and Procurement** — bills, tariffs, contracts, demand charges, cost allocation, budgets, forecasts and procurement scenarios.
7. **Steel Process Intelligence** — EAF, DRI/HBI, BF–BOF, ladle furnace, casting, reheating, rolling and utilities.
8. **EnMS and ISO 50000** — energy review, SEUs, objectives, targets, operational control, competence, audits, management review and clause evidence.
9. **Improvement and M&V** — opportunity register, business cases, action plans, approvals, project tracking and savings verification.
10. **Carbon and Resource Management** — energy-related emissions, product carbon, water, materials, by-products, renewable energy and recovered heat.

## 5. Steel-native product requirements

Steel is not a generic manufacturing template. Comparisons must respect process route, product mix, grade, boundary and allocation rules.

### 5.1 Electric Arc Furnace (EAF)
- Energy per heat and per tonne, with heat identity and production timestamps.
- Stage-level view: charging, melting, refining, tapping and delays where data is available.
- Electricity, oxygen, natural gas, carbon, electrodes and relevant auxiliary loads.
- Scrap/DRI/HBI mix, charge mass, grade, yield and tap weight as explanatory variables.
- Power-on time, tap-to-tap time, demand peaks and idle/standby losses.
- Compare heats only after normalizing for relevant charge, grade, route and operating conditions.

### 5.2 DRI/HBI
- Gas and electricity per tonne; feedstock and product quality.
- Process-gas and energy balance, reduction conditions and recovery streams.
- Scenario analysis for natural gas and hydrogen blends, when supported by measured data and validated process assumptions.
- Heat recovery and gas utilization opportunities.

### 5.3 BF–BOF
- Coke, coal, injected fuels, process gases, oxygen, steam and electricity.
- By-product gas generation, transfer, consumption and flaring.
- Hot-metal and crude-steel boundaries, allocation and reconciliation.
- Avoid double counting internal gas and energy transfers.

### 5.4 Reheating and rolling
- Energy per tonne by furnace, campaign, grade, thickness and product.
- Temperature curves, line speed, yield, idle/standby periods and burner/combustion indicators where available.
- Heat recovery, furnace utilization and production-schedule effects.

### 5.5 Utilities
- Captive power, substations, steam, compressed air, oxygen, nitrogen, cooling water, pumps, fans and dedusting.
- Utility generation and consumption balance; distribution losses and specific consumption.
- Peak demand, power factor and load flexibility.

**Domain rule:** distinguish (a) energy carriers, (b) process materials/consumables, and (c) losses/emissions. Oxygen, electrodes, carbon and water may materially affect process economics but must not be silently classified as purchased energy. Use explicit conversion and allocation policies.

## 6. Differentiating capabilities

The following capabilities create a defensible steel-focused position:

- **Steel Energy Digital Twin:** navigable representation of process routes, energy flows, equipment, meters, production and constraints.
- **Heat-Level Energy Intelligence:** explain why one heat or batch differs from a comparable cohort.
- **Energy Loss Intelligence:** identify and quantify losses, leaks, idle loads, abnormal baseload and reconciliation gaps.
- **Production-Energy Scenario Studio:** estimate energy and cost impacts of product mix, charge mix, schedules, operating windows and route changes.
- **Energy Cost Simulator:** replay bills and tariffs, model peak penalties and compare operating scenarios.
- **Energy Flexibility Manager:** identify controllable loads and quantify flexibility without issuing unsafe control commands.
- **Waste-Heat Opportunity Manager:** track source, temperature/quality, sink, recoverable quantity, feasibility and verified outcome.
- **Explainable Energy Assistant:** answer questions with source references, calculation lineage, confidence and explicit uncertainty.
- **Opportunity-to-Verified-Savings Pipeline:** connect anomaly/opportunity, business case, owner, action, evidence and M&V.

These are target capabilities, not claims that the current repository already implements them.

## 7. Recommended product architecture upgrades

### 7.1 Preserve the chosen technical foundation
- Backend: FastAPI modular monolith.
- Frontend: React + Vite + TypeScript.
- Frontend architecture reference: Refine.
- UI reference: Ant Design Pro; selectively adopt compatible components after peer-dependency, accessibility, RTL, maintenance and licensing checks.
- API: versioned REST/OpenAPI with generated TypeScript contracts.
- Transactional store: PostgreSQL; validate TimescaleDB or another time-series option against representative workload before commitment.

### 7.2 Add explicit architecture layers
1. **Experience layer:** role-oriented workspaces for operator, energy manager, process engineer, finance, auditor and executive.
2. **Domain/application layer:** bounded contexts for industrial structure, measurement, production, energy accounting, performance, bills, steel intelligence, EnMS, actions and M&V.
3. **Industrial data layer:** connectors, ingestion, normalization, quality, provenance, asset context and time-series access.
4. **Analytics layer:** deterministic calculations and versioned models before predictive/AI services.
5. **Integration layer:** historian, OPC UA, Modbus, MQTT, SCADA, MES, ERP, file imports and external emissions-factor sources.
6. **Governance/security layer:** identity, tenancy, permissions, audit, data retention and standard-edition management.

### 7.3 Data contracts are a release-critical product feature
Every measurement and KPI must define:
- value, unit, quantity kind and conversion basis;
- source, source record, event time and ingestion time;
- asset, organizational and process boundary;
- quality status, validation result and lineage;
- production context and allocation rule where applicable;
- correction/version history.

No dashboard should conceal missing, estimated, stale or invalid data. Show data coverage and quality beside performance results.

### 7.4 Build a domain model, not a vendor-specific connector model
Normalize protocol-specific payloads at adapters. Keep vendor tags and source identifiers as provenance. The domain model should remain portable across automation vendors and existing historians.

### 7.5 Optimization must be safety staged
1. Observe and explain.
2. Forecast and simulate.
3. Recommend constrained operating scenarios.
4. Support operator-approved planning.
5. Consider closed-loop control only after a separate safety case, process validation, OT cybersecurity review and explicit operator governance.

No autonomous control of EAF or other critical process equipment is in the initial roadmap.

## 8. ISO and standards coverage policy

Standards are versioned product configuration, not hard-coded labels. The initial standards register should include:
- ISO 50001:2018 and Amendment 1:2024;
- ISO 50006:2023 for EnPI/EnB;
- ISO 50005:2021 for phased EnMS implementation;
- ISO 50004:2020 implementation guidance;
- ISO 50002-1:2025 and applicable process audit guidance;
- ISO 50015:2014 for measurement and verification;
- ISO 50009:2021 where common EnMS across multiple organizations is relevant.

Maintain an edition-aware clause/evidence map and a standards update process. ISO publishes standards; ISO itself does not certify organizations. Nemo supports implementation and evidence management but does not confer certification.

## 9. Product priorities

| Priority | Capability | Reason |
|---|---|---|
| P0 | Tenant security, industrial hierarchy, units, measurement quality and provenance | Without trusted foundations, every downstream KPI and workflow is unreliable. |
| P0 | Production-contextualized energy model for steel | This is the core vertical differentiation and basis for meaningful comparisons. |
| P0 | Energy accounting, balance and reconciliation | Provides a defensible view of where energy enters, moves, is used and is lost. |
| P1 | EnPI/EnB and baseline diagnostics | Converts raw consumption into normalized performance evidence. |
| P1 | Bills, tariffs, cost allocation and peak demand | Connects operational deviations to financial impact. |
| P1 | Steel process intelligence for the selected pilot route | Delivers daily plant value with a bounded implementation scope. |
| P1 | Opportunity/action/M&V lifecycle | Turns analysis into measurable operational improvement. |
| P1 | ISO 50001 core workflows and evidence traceability | Makes the operational system usable for formal EnMS governance. |
| P2 | Forecasting, anomaly prioritization and scenario simulation | Builds on data quality and stable KPI definitions. |
| P2 | Carbon/product footprint, renewables, storage and flexibility | Expands value after energy and production boundaries are reliable. |
| P3 | Advanced AI assistant and constrained optimization | Requires governed data, validated models and operational trust. |

## 10. Product acceptance principles

A capability is not complete because a screen exists. Each released capability must have:
- an agreed user and operational decision;
- defined domain boundary and data contract;
- authorization and tenant tests;
- calculation specification and test cases where applicable;
- traceable source data and quality states;
- failure, stale-data and correction behavior;
- observable operational status;
- user acceptance criteria and documentation.

## 11. Sources

Vendor and standards sources below describe publicly advertised capabilities. They are not independent performance validation.

- [Siemens SIMATIC Energy Manager](https://www.siemens.com/en-us/products/simatic-energy-management/energy-manager/)
- [Rockwell FactoryTalk Energy Manager](https://www.rockwellautomation.com/en-us/products/software/factorytalk/innovationsuite/factorytalk-energy-manager.html)
- [Schneider Electric EcoStruxure Resource Advisor](https://www.se.com/ww/en/work/services/se-advisory-services/intelligent-software/resource-advisor/)
- [ABB Ability OPTIMAX](https://www.abb.com/global/en/areas/automation/solutions/industrial-software/energy-management/energy-optimization-optimax)
- [IngSoft InterWatt — Energy Management](https://interwatt.ingsoft.com/en-en/application-areas/management-systems/energy-management)
- [IngSoft InterWatt — Energy Controlling](https://interwatt.ingsoft.com/en-en/application-areas/tasks/energy-controlling)
- [Spacewell Energy](https://spacewell.com/energy-management-software/)
- [AVEVA PI Server](https://www.aveva.com/en/products/aveva-pi-server/)
- [Danieli technological packages](https://www.danieli.com/en/products/technological-packages.htm)
- [ISO 50001:2018](https://www.iso.org/standard/69426.html)
- [ISO 50006:2023](https://www.iso.org/standard/79367.html)
- [ISO 50002-1:2025](https://www.iso.org/standard/83645.html)
- [ISO energy management and audit standards](https://www.iso.org/publication/PUB200500.html)
- [ISO — ISO 50001 and certification](https://www.iso.org/iso-50001-energy-management.html)

Steel-specific public materials from [Primetals Technologies](https://www.primetals.com/) should be reviewed in a dedicated technical demo/RFP alongside Danieli and plant automation suppliers.
