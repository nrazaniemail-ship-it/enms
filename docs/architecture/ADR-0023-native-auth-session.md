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
4. Enforce absolute session expiry, idle expiry, logout/revocation and password-change revocation. Session rotation preserves the original absolute expiry; replay of a replaced token revokes its complete session family.
5. Keep CSRF protection for cookie-authenticated state-changing requests.
6. Keep Center and Club memberships separately scoped; a session created for one portal must not authorize the other.

## Rationale

This decision follows the actual Najat Native service behavior (opaque random session token with hash-at-rest), avoids inventing a JWT implementation that is not present in that service, and allows immediate server-side revocation and membership/permission re-evaluation. The design-document asymmetric JWT option remains a future alternative only if Najat's implementation is deliberately migrated and the two systems are re-evaluated together.

## PR #28 implementation scope (acceptance remains CI/E2E-gated)

- Username is the sole login identifier and is normalized independently from the display name. Email is a contact/delivery destination only; it is never queried as a login credential. New invitations require a syntactically valid email address and verified ownership before the account is considered activated. Existing users retain their usernames; email is added without guessing or backfilling.
- Argon2id parameters aligned with Najat Native (m=19456, t=2, p=1) and password minimum 12 bytes.
- Single-use, hashed activation and recovery links delivered to the profile email through an encrypted transactional outbox and SMTP adapter. Raw tokens must never be returned by user-management APIs or logged. Activation and password recovery are distinct flows; temporary password-change sessions are limited to ten minutes.
- Session rotation and session-family replay/reuse detection; standard absolute lifetime defaults to 12 hours, plus configured idle expiry.
- MFA challenge/enrollment, TOTP replay prevention and one-time recovery codes.
- Single-use, hashed, short-lived recovery tokens delivered without account enumeration; verified email-change links are separate from login identity.
- Database-backed distributed HMAC throttling keyed by normalized username and source IP; consistent failure windows and audit events.
- Integration and E2E tests for both portals, forced password change, MFA, recovery, revocation, session replay, throttling, invitation and tenant isolation.

## Rollout constraints

Email delivery requires SMTP/provider credentials in the Backend runtime secret manager and a reachable Backend deployment. GitHub Pages is static hosting and cannot serve these authentication endpoints. No secrets belong in Vite variables, frontend bundles, source control or browser storage.


The PR implementation now includes the outbox schema/worker, token-free invitation and recovery APIs, username/IP HMAC buckets, ten-minute restricted password-change sessions, session-family rotation/replay revocation, email ownership confirmation, and corresponding regression/E2E tests. This status describes code committed to the PR branch only; completion is not accepted until the latest CI and Playwright runs pass.
