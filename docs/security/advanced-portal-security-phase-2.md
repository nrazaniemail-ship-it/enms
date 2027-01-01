# Advanced portal security — phase 2

## Scope and invariants

This change is layered on `feat/portal-authentication-backend`; it does not modify or merge PR26. Identity and session metadata remain server-side. Energy projects, meter readings, shift plans, alerts, evidence and backups remain Local-First and are not moved into the identity database.

## Target controls

1. **MFA/TOTP** — RFC 6238 TOTP (30-second step, SHA-1, six digits, ±1 step); encrypted TOTP seeds using a deployment-managed Fernet key; enrollment requires password re-authentication and confirmation of a live code; recovery codes are high-entropy, one-use, stored only as hashes; MFA is enforced per portal membership/policy and cannot be bypassed by switching portal.
2. **Session lifetime** — eight-hour absolute lifetime and thirty-minute idle timeout; rotate session identifiers after password/MFA changes; revoke all sessions after credential recovery, MFA reset or role/activation changes; expose session metadata for security review; cleanup expired sessions through a scheduled maintenance command.
3. **Password recovery** — no username-only reset and no predictable shared temporary password. Recovery requests return a uniform response; issue single-use, hashed, short-lived (20-minute) tokens only after verified out-of-band delivery; redeeming a token requires MFA/recovery-code proof when MFA is enabled and revokes all sessions. Until a verified email/SMS delivery provider is configured, self-service delivery remains disabled; portal admins can issue a time-limited one-use recovery grant after out-of-band identity verification and the action is audited.
4. **Security telemetry** — append-only event records for login success/failure, throttling, MFA enrollment/challenge/recovery, password reset/change, session revocation and admin actions; never log passwords, raw tokens, TOTP seeds or recovery codes. Add event indexes, retention policy, and portal-admin read-only event summaries.
5. **Concurrent login defense** — database-backed, atomic per-account and per-IP throttles; generic failure responses; lockout state updated under row lock/atomic update; bounded concurrency and no process-local-only security counters.
6. **Database** — composite indexes for login throttles/events/session expiry and portal-scoped membership/session queries; migration is additive and reversible; PostgreSQL is the authoritative concurrency/RLS validation target.

## Configuration / deployment gates

- HTTPS and secure cookies are mandatory outside local development.
- Configure `EMP_MFA_ENCRYPTION_KEY` from a secret manager; never commit it.
- Configure a verified email/SMS delivery adapter before enabling self-service recovery.
- Set alert thresholds and event retention to match deployment scale.
- Run migrations before deploying application code; verify PostgreSQL migration head and RLS tests.

## Acceptance criteria

- TOTP enrollment, confirmation, challenge, replay rejection, recovery-code one-time use and cross-portal isolation tests.
- Idle and absolute expiration tests with deterministic clock control.
- Concurrent failed-login tests against PostgreSQL proving limits cannot be bypassed by parallel requests.
- Recovery-token expiry, replay, session revocation and uniform-response tests.
- Audit redaction and portal-scoped event visibility tests.
- Full CI (SQLite + PostgreSQL) and Playwright pass on the new branch.
