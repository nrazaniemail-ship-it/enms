# Frontend architecture

The frontend follows a provider-driven architecture:

- **React 19 + TypeScript**: application runtime and strict typing.
- **Refine v5**: domain resources, CRUD orchestration, form workflows, and API resource abstraction.
- **Ant Design 5 / Pro Components**: enterprise design system and reusable UI.
- **TanStack Query v5**: the single query/mutation cache, configured through Refine's QueryClient integration.
- **React Router 7**: URL, nested route, and navigation ownership; Refine's router provider bridges resource actions to it.

## Boundaries

- `src/resources.ts` is the canonical resource/route registry.
- `src/dataProvider.ts` maps Refine operations to the FastAPI `/v1` API.
- `src/api.ts` remains the low-level fetch/CSRF transport for exceptional workflows and uploads.
- Feature pages should progressively move from ad-hoc `useEffect + fetch` and imperative mutations to Refine hooks (`useList`, `useOne`, `useCreate`, `useUpdate`, `useDelete`) and Refine Ant Design form/table integrations.
- TanStack Query configuration belongs to the Refine QueryClient; do not mount a second QueryClientProvider.
- React Router owns URL routing. Refine's router provider is an adapter, not a competing router.
- The temporary demo auth provider is not authorization. Backend permissions remain authoritative.

## React 19 and Ant Design 5

Ant Design 5's legacy static render APIs are bridged to React 19 with `unstableSetRender` and ReactDOM `createRoot`. Keep this compatibility bridge at the application entry point until the Ant Design major-version strategy changes.
