# Repository Structure and Ownership

**Status:** Proposed baseline v1.0

## Target layout

```text
/
├── apps/
│   └── web/                         # React + Vite application
├── backend/
│   ├── app/
│   │   ├── main.py                  # ASGI entry point
│   │   ├── core/                    # settings, logging, security primitives
│   │   ├── api/                     # API version routers and dependencies
│   │   ├── modules/                 # bounded contexts
│   │   └── infrastructure/          # shared adapters and persistence setup
│   ├── migrations/                  # Alembic migrations
│   ├── tests/
│   └── pyproject.toml
├── packages/
│   ├── api-client/                  # generated OpenAPI client/types
│   ├── ui/                          # genuinely shared UI primitives
│   └── config/                      # shared frontend tooling configuration
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── data-model/
│   ├── security/
│   ├── decisions/
│   └── standards/
├── modules/                         # legacy domain assets during migration only
├── prototypes/                      # frozen reference prototypes during migration
├── infrastructure/
│   ├── containers/
│   ├── database/
│   └── deployment/
├── scripts/
├── tests/                            # cross-application / end-to-end tests
├── package.json                     # workspace scripts
├── pnpm-workspace.yaml
└── README.md
```

## Placement rules

- Keep the existing backend in place initially; do not move it merely to achieve visual symmetry.
- `apps/web` is the production frontend.
- `backend/app/modules` owns backend business behavior.
- `modules/bill-assessment/schema.sql` remains a migration reference until its schema is reconciled with SQLAlchemy/Alembic. Do not maintain two competing schema authorities.
- `prototypes/` remains read-only reference material until each screen is replaced and reviewed.
- `packages/api-client` is generated from the backend OpenAPI schema. Do not hand-edit generated files.
- `packages/ui` contains only cross-feature components; feature-specific UI stays with its feature.
- `docs/decisions` stores accepted and superseded architecture decision records.

## Naming

- Python: snake_case modules and functions; explicit domain names.
- TypeScript: PascalCase React components and types; camelCase variables/functions; kebab-case feature folders.
- Database: snake_case tables/columns, explicit foreign keys and indexes.
- API: plural resource names, stable identifiers and ISO-8601 timestamps.
- Units: every physical quantity has an explicit UCUM-compatible or documented unit code; never infer a unit from a label.

## Workspace tooling

Use one pinned package manager and lockfile. pnpm is the proposed default for the web workspace. Pin Node and Python supported versions in repository tooling. Do not add a second frontend package manager or duplicate lockfiles.

## Dependency direction

Frontend features depend on shared frontend packages and generated API contracts. Backend modules may depend on shared backend core abstractions, but must not import each other's ORM models or repositories directly. Cross-module use cases are invoked through application interfaces. Domain modules do not import framework or infrastructure packages.
