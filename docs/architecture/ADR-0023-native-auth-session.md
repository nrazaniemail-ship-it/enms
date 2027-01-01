# ADR-0023: Native authentication session token for Nemo

- Status: Accepted for implementation
- Date: 2027-01-01
- Scope: Nemo native authentication; two independently scoped portals (Energy Center and Energy Club)

## Context

The Najat identity architecture document describes asymmetric signed access tokens, while the current Najat Native Authentication implementation issues a cryptographically random opaque session token and stores only its hash in PostgreSQL. These are materially different session contracts. The requested compatibility target is the implemented Native path, not the transitional Firebase/OIDC adapters and not the temporary frontend mock.

## Decision

Nemo will follow the observed Najat Native implementation and use opaque server-side sessions:

1. Generate a cryptographically secure random token (at least 256 bits); send it only in a Secure, HttpOnly cookie (SameSite policy configured for the deployment).
2. Persist only a one-way hash of the token in PostgreSQL. Never persist or log the raw token.
3. Resolve user, active account state, membership, portal, tenant, role and permissions from PostgreSQL on every authenticated request. Never accept tenant, role or permission claims from the browser.
4. Enforce absolute session expiry, idle expiry, logout/revocation and password-change revocation. Session rotation and family/reuse detection are required parity work before calling the implementation complete.
5. Keep CSRF protection for cookie-authenticated state-changing requests.
6. Keep Center and Club memberships separately scoped; a session created for one portal must not authorize the other.

## Rationale

This decision follows the actual Najat Native service behavior (opaque random session token with hash-at-rest), avoids inventing a JWT implementation that is not present in that service, and allows immediate server-side revocation and membership/permission re-evaluation. The design-document asymmetric JWT option remains a future alternative only if Najat's implementation is deliberately migrated and the two systems are re-evaluated together.

## Required parity work (not yet complete in PR #28)

- Canonical normalized email identity; verified email required for new account provisioning. Existing accounts remain unmigrated until their email is verified.
- Argon2id parameters aligned with Najat Native (m=19456, t=2, p=1) and password minimum 12 bytes.
- Random temporary credential / activation link delivered through SMTP adapter + transactional outbox; force a password-change-only short-lived session until password rotation completes. Do not expose raw grants in admin API responses.
- Session rotation and session-family replay/reuse detection; standard absolute lifetime aligned to Najat Native (12 hours), plus configured idle expiry.
- MFA challenge/enrollment, TOTP replay prevention and one-time recovery codes.
- Single-use, hashed, short-lived recovery tokens delivered without account enumeration.
- Database-backed distributed throttling by normalized identity and IP; consistent failure windows and audit events.
- Integration and E2E tests for both portals, forced password change, MFA, recovery, revocation, session replay, throttling, invitation and tenant isolation.

## Rollout constraints

Email delivery requires SMTP/provider credentials in the Backend runtime secret manager and a reachable Backend deployment. GitHub Pages is static hosting and cannot serve these authentication endpoints. No secrets belong in Vite variables, frontend bundles, source control or browser storage.
