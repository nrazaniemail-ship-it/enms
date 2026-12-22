# ISO 50001:2018 → Platform Module Map

Build these AFTER operational data and baselines work. Verify clause details against the current official standard text.

| Clause | Requirement theme | Platform realization | Data source |
|---|---|---|---|
| 4 Context | Context, interested parties, scope/boundaries | Scope & boundary wizard (sites/units/carriers) | master data |
| 5 Leadership | Policy, roles, responsibilities | Policy docs, RACI, approvals | document control |
| 6.1 | Risks & opportunities | Risk/opportunity register linked to actions | action register |
| 6.2 | Objectives, targets, action plans | Targets tied to EnPIs; plan with owner/budget/dates | enpi, action |
| 6.3 | Energy review | Auto-generated: energy sources, past/present use, SEU identification (Pareto), relevant variables, opportunities | measurement, seu |
| 6.4 | EnPIs | EnPI catalog, formula/model versions, boundaries | indicators |
| 6.5 | EnB | Baseline versions, validation, normalization, re-baselining triggers | baseline |
| 6.6 | Energy data collection plan | Measurement plan, meter list, calibration schedule | meters/tags |
| 7 Support | Competence, awareness, communication, documented information | Training records, communications log, document control (versioning, approvals) | docs |
| 8.1 | Operational control | Operating criteria per SEU, alert linkage, checklists | alerts |
| 8.2 | Design | Energy-performance checklist for new/modified equipment | projects |
| 8.3 | Procurement | Energy criteria for purchases/services | procurement log |
| 9.1 | Monitoring, measurement, analysis | Dashboards, M&V, calibration status | analytics |
| 9.2 | Internal audit | Audit programme, checklists, findings, evidence links | audit module |
| 9.3 | Management review | Auto-pulled review pack (inputs per 9.3.2) and recorded outputs | reports |
| 10 | Nonconformity, continual improvement | CAPA workflow tied to alerts/audit findings | actions |

## Family map (use as roadmap; verify scopes)
- ISO 50002: energy audits → audit templates, data-driven energy-audit report generator.
- ISO 50003: requirements for certification bodies → informational; useful for readiness checklist.
- ISO 50004: guidance for implementing EnMS → implementation wizard.
- ISO 50005: phased implementation → maturity self-assessment per phase.
- ISO 50006: EnB & EnPI → core analytics engine (Month 3).
- ISO 50007: energy services → service-provider workflow, if offered.
- ISO 50009: multi-organization → multi-site/supply-chain roll-up.
- ISO 50015: M&V → verification module (Month 5).
- ISO 50047: determination of energy savings → savings reporting methods.

## Design principles
- Evidence by link: every audit/review statement links to data, model version, or document revision.
- Document control: states (draft → review → approved → obsolete), e-signature, change history, periodic review reminders.
- Export: PDF/Word templates in Persian for audit and management review packs.
- Certification readiness score: % clauses with evidence, open nonconformities, overdue actions.
