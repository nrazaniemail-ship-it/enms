# Nemo Product Capability Map

**Status:** Proposed product baseline v1.0  
**Purpose:** Translate the competitive review into an implementable product structure.

## 1. Product promise

Nemo connects industrial energy data to production context, financial outcomes and continuous improvement. The initial vertical is the steel supply chain; the product architecture remains extensible to other energy-intensive industries.

## 2. User workspaces

| Workspace | Primary user | Decisions supported |
|---|---|---|
| Plant Operations | Operator, shift supervisor | What is consuming abnormally now? Is the data trustworthy? Which loads or process states need attention? |
| Energy Management | Energy manager | Where is energy used/lost? Are EnPIs improving? Which SEUs and opportunities require action? |
| Process Intelligence | Process/production engineer | Why do comparable heats, batches or campaigns differ? Which production variables explain energy performance? |
| Cost and Procurement | Finance, energy procurement | Why did cost change? Which tariff, demand or contract factors drive exposure? |
| Improvement Portfolio | Project owner, plant manager | Which actions have the strongest verified business case? Are savings real and sustained? |
| EnMS and Assurance | EnMS manager, auditor | Which requirements apply? Is evidence current, approved and traceable? |
| Enterprise Portfolio | Corporate energy/sustainability lead | Which sites are underperforming? Where should capital and management attention be directed? |

## 3. Capability domains and ownership

| Domain | Core capabilities | Primary records / concepts | Dependencies |
|---|---|---|---|
| Identity and Tenancy | Authentication, organizations, memberships, RBAC/ABAC, site scope, audit | Tenant, organization, membership, role, permission, audit event | None |
| Industrial Structure | Enterprise/site/area/unit/line/equipment hierarchy; process routes | Site, area, unit, asset, process route, production line | Identity |
| Energy Resources | Carriers, streams, utilities, conversion factors, boundaries | Energy carrier, stream, source, sink, conversion, allocation policy | Industrial Structure |
| Industrial Data Platform | Connectors, import jobs, tags, meters, time series, quality, provenance | Data source, connector, tag, meter, measurement, quality issue, lineage | Identity, Industrial Structure, Energy Resources |
| Production Context | Products, grades, heats, batches, shifts, schedules, states, downtime | Product, grade, heat, batch, shift, event, production record | Industrial Structure, Data Platform |
| Energy Accounting | Meter hierarchy, energy balance, reconciliation, allocation, loss accounting | Energy account, flow, balance, allocation, reconciliation result | Energy Resources, Data Platform, Production Context |
| Bill and Cost Assessment | Bill intake, validation, tariffs, contracts, demand charges, budgets, cost allocation | Utility account, bill, bill line, tariff, contract, cost record | Identity, Energy Resources, Energy Accounting |
| Energy Performance | EnPI, EnB, influencing variables, regression, CUSUM, diagnostics, benchmarking | EnPI definition, baseline, model version, result, diagnostic | Energy Accounting, Production Context |
| Steel Intelligence | EAF, DRI/HBI, BF–BOF, LF, casting, reheating, rolling, utilities | Route-specific process events and normalized performance facts | Data Platform, Production Context, Energy Accounting |
| EnMS / ISO | Energy review, SEU, objectives, targets, operational control, competence, audits, management review | Standard edition, clause, applicability, evidence, review, finding | Identity, Energy Performance, Improvement |
| Improvement and M&V | Opportunities, business cases, action plans, approval, project tracking, verification | Opportunity, action, owner, measure, savings model, M&V report | Energy Performance, Cost, Steel Intelligence |
| Carbon and Resources | Scope 1/2 energy emissions, product carbon, water, by-products, renewables, waste heat | Emission factor, footprint, resource balance, recovery opportunity | Energy Accounting, Production Context |
| Optimization and Scenarios | Forecasting, peak scenarios, scheduling, flexibility, recommendations | Forecast, scenario, constraint, recommendation, operator decision | Data Platform, Steel Intelligence, Cost, Performance |

## 4. Core cross-domain contracts

### 4.1 Measurement contract
A measurement must carry a value, unit, quantity kind, asset/meter/tag, event time, ingestion time, source, source record identifier, quality status and transformation lineage. Corrections must be versioned, not silently overwritten.

### 4.2 Production context contract
A production fact must carry site, process route, unit/equipment where relevant, product/grade, heat/batch/campaign identifier, event time, quantity/unit, operating state and provenance. Missing context is explicit, not inferred without a recorded rule.

### 4.3 Energy flow contract
An energy flow must identify carrier, source, sink, time interval, quantity/unit, boundary, direction and whether it is purchased, generated, recovered, consumed, exported or internally transferred. Reconciliation status and uncertainty are retained.

### 4.4 KPI contract
An EnPI or KPI must identify formula/version, unit, boundary, time basis, numerator, denominator, influencing variables, normalization method, source coverage, quality threshold and approval status.

### 4.5 Evidence contract
Evidence must identify requirement/standard edition, owner, source record or document, validity period, approval state, access scope and audit history.

## 5. Steel route coverage

| Process route | First-class energy and production dimensions | Key comparisons |
|---|---|---|
| EAF | Heat, charge mix, scrap/DRI/HBI, grade, tap weight, power-on, oxygen, gas, carbon, electrodes, auxiliary loads | kWh/t and total cost per heat; stage duration; demand peak; comparable heat cohorts |
| DRI/HBI | Feed quality, product quality, gas, electricity, process gas, recovery, hydrogen blend assumptions | Energy per tonne; gas utilization; recovery; scenario sensitivity |
| BF–BOF | Coke, coal, injected fuels, process gases, oxygen, steam, electricity, hot metal and crude steel | Integrated balance; by-product gas allocation; energy per tonne at explicit boundaries |
| Ladle furnace and casting | Heat/batch, grade, treatment time, power, gas, cooling, yield and delays | Energy per tonne and per heat; idle and process waiting |
| Reheating and rolling | Furnace, campaign, grade, dimensions, temperature, speed, fuel, yield, standby | Fuel per tonne; thermal profile; idle/standby; production-mix normalized comparisons |
| Utilities | Power, steam, compressed air, oxygen, nitrogen, cooling water, pumps, fans, captive generation | Specific utility use; distribution loss; peak demand; recovery potential |

## 6. Release boundaries

- **MVP:** one pilot site, one selected steel route and a small set of high-value utilities; manual CSV/Excel import is acceptable if provenance and quality are preserved.
- **Operational release:** scheduled/reliable ingestion, alerts, energy balance, daily work queues and production-contextualized KPIs.
- **Enterprise release:** multi-site governance, portfolio benchmarking, consolidated budgets, cross-site templates and delegated administration.
- **Advanced release:** validated predictive models, scenario optimization, carbon/product footprint and controlled integrations.

## 7. Explicit non-goals for the first product releases

- Replacing SCADA, PLC, MES or a plant historian.
- Building a general-purpose industrial historian.
- Autonomous process control.
- Treating every material or consumable as an energy carrier.
- Comparing dissimilar steel routes without explicit normalization and boundary rules.
- Claiming ISO certification or automatic conformity.
