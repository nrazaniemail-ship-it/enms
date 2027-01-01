# Security and Tenant Isolation Baseline

**Status:** Proposed baseline v1.0

## 1. Trust boundaries

Treat browser input, uploaded files, industrial gateways, imported spreadsheets and third-party APIs as untrusted. Tenant identity and permissions must be established by the authenticated server-side principal, never by trusting a client-supplied tenant header.

## 2. Tenant model

- A tenant is the security and commercial isolation boundary.
- A tenant may contain multiple organizations, enterprises and sites according to the agreed business model.
- Every tenant-owned entity has a non-null tenant identifier or an explicit, reviewed global reference classification.
- Tenant context is derived from the authenticated identity/session and validated membership.
- A request may act only within an explicitly authorized tenant context.
- Background jobs carry immutable tenant context and re-check authorization at execution boundaries.
- Cross-tenant administration is a separate privileged capability with audit logging.

The existing `X-Tenant-ID` header may be retained temporarily as a requested context selector, but it is not proof of identity or authorization. The backend must verify that the authenticated principal is a member of that tenant and is allowed to perform the requested action.

## 3. Authorization

Start with role-based access control plus resource scope:
- Platform administrator
- Tenant administrator
- Enterprise/site administrator
- Energy manager
- Process/production engineer
- Operator/data steward
- Auditor/read-only reviewer

Roles are templates, not hard-coded business logic. Permissions should be explicit actions on resources and constrained by tenant/site/EnMS scope. Enforce authorization in application services, not only in UI navigation or API route visibility.

## 4. Database controls

- Include tenant_id in tenant-owned tables and indexes.
- Use composite uniqueness/foreign-key patterns where appropriate to prevent cross-tenant references.
- Evaluate PostgreSQL Row-Level Security as defense in depth after connection-pool context propagation and migration behavior are tested.
- Never rely on RLS as the only authorization mechanism.
- Add automated tests proving tenant A cannot read, update, delete or infer tenant B data.
- Use least-privilege database roles for runtime and migrations.

## 5. File security

- Enforce upload size limits and allowlisted extensions.
- Inspect actual file signatures/content; do not trust browser MIME type.
- Generate server-side object identifiers; never use user filenames as storage paths.
- Store files outside the web root/private object storage.
- Apply malware scanning where available.
- Authorize every download and record access to sensitive documents.
- Retain checksum, uploader, tenant, source, processing status and retention metadata.
- Avoid logging file contents, credentials or sensitive personal data.

## 6. Application security

- Use a maintained identity provider or a reviewed authentication implementation; do not invent custom password cryptography.
- Store secrets in environment/secret management, never in source control.
- Use secure cookies or a carefully reviewed token strategy; protect state-changing requests against CSRF where applicable.
- Apply CORS allowlists, rate limits, request size limits and safe error responses.
- Validate all inputs and constrain query complexity.
- Record security-relevant events with actor, tenant, action, resource, timestamp and correlation ID.
- Protect logs and backups as sensitive production data.

## 7. Release gates

A release is blocked if:
- unauthenticated access reaches protected resources;
- tenant scope can be bypassed;
- secrets are committed;
- file upload validation is missing;
- migrations fail from an empty supported database;
- critical security tests fail.
