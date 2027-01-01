# Backend (FastAPI modular monolith)

## Run
```
cd backend
pip install -e ".[dev]"
cp .env.example .env        # set EMP_DATABASE_URL (PostgreSQL in production)
alembic upgrade head
uvicorn app.main:app --reload
pytest
```

## Bill assessment slice (v0.1)
- `POST /v1/bills/documents` — idempotent upload (SHA-256), PDF/PNG/JPG
- `POST /v1/bills` — structured bill (manual entry now, OCR later): validates, then recommends
- `GET  /v1/bills/{id}`
- Bills failing a blocking validation rule are `needs_review` and produce no recommendations.
- Tenant comes from `X-Tenant-ID` header (placeholder until auth + row-level security).
- Tariff-dependent estimates carry their assumptions; verify against current official tariffs.

Not built yet: OCR stage, review UI, gas/water recommendation rules, auth.


## Portal authentication

The identity service is independent from browser-local energy workspaces. The Center and Energy Club use distinct portal memberships, sessions and tenant IDs. A session for one portal cannot enter the other portal. Operational energy data remains in the browser's Local-First stores; identity, password hashes, sessions and security events remain in the backend database.

### First deployment

1. Apply migrations through revision \`0019\` (\`alembic upgrade head\`).
2. Set \`EMP_DATABASE_URL\` to PostgreSQL for production. Keep the database private.
3. Set \`EMP_COOKIE_SECURE=true\`, \`EMP_COOKIE_SAMESITE=none\`, and \`EMP_CORS_ORIGINS\` to the exact HTTPS frontend origin(s), separated by commas. Never use \`*\` with credentialed CORS.
4. Build the frontend with \`VITE_API_BASE_URL=https://your-api-host.example\`. The frontend and API must both use HTTPS. Prefer a same-site reverse proxy/domain where possible because browsers may block third-party cookies.
5. Bootstrap one administrator for each portal using a distinct tenant ID:
   \`\`\`sh
   python -m app.auth.cli center-admin 100 center_head center
   python -m app.auth.cli club-admin 200 admin club
   \`\`\`
   The CLI prompts for a secure bootstrap password (12+ characters). The portal administrator can then use «بازنشانی رمز همه کاربران» in the relevant portal to issue individual one-use recovery grants. This revokes active sessions and MFA factors; distribute each grant only to its verified account owner.
6. New accounts created from the portal user directory receive a cryptographically random, single-use activation grant valid for 20 minutes. The user redeems it to set a private password; the shared temporary password is no longer used for new accounts or admin resets.

### Security behaviour

- Password hashes use Argon2id; raw passwords are not persisted.
- Session and CSRF tokens are random; only token hashes are stored server-side.
- Session cookies are HttpOnly; CSRF protection uses a separate cookie and request header.
- Login failures are throttled and accounts are temporarily locked after repeated failures.
- Password changes and administrative resets revoke existing sessions.
- Legacy accounts marked for password rotation remain blocked from domain operations until the user chooses a password of at least 12 characters. New accounts use single-use activation grants instead of a shared temporary password.
- Portal administrators can manage only users in their own tenant and portal.
- Local-First energy data is not uploaded as part of login or identity operations.

The bulk password reset endpoint is intentionally portal-scoped and privileged: \`POST /v1/users/password/reset-all\`. Use it only during controlled onboarding or credential rotation.


## Advanced portal security (revision 0020)

- TOTP MFA uses RFC 6238, with an encrypted seed, replay-protected time-step counter, and ten hashed one-use recovery codes. Configure `EMP_MFA_ENCRYPTION_KEY` using a Fernet key from a secret manager; without it MFA enrollment returns 503.
- The login UI accepts a six-digit authenticator code or one-use recovery code. Enrollment is available through `POST /v1/auth/mfa/enroll/start` (password re-authentication) and `POST /v1/auth/mfa/enroll/confirm`; recovery codes are returned once and must be saved offline.
- Sessions have an eight-hour absolute lifetime and a thirty-minute idle timeout. Activity is refreshed at most once per minute. Credential changes, recovery and MFA disable revoke all sessions.
- Portal admins can issue a 20-minute, one-use recovery grant after verifying the user's identity through a trusted out-of-band process: `POST /v1/auth/recovery/admin-issue/{user_id}`. The raw token is returned once; deliver it to the verified user over a separate trusted channel. Redeem with `POST /v1/auth/recovery/redeem`. There is no self-service email delivery until a verified delivery provider is configured.
- Portal admins can inspect the latest 100 scoped security events at `GET /v1/auth/security/events`. Event records do not contain passwords, TOTP seeds, recovery codes or raw session tokens.
- PostgreSQL login attempts are serialized per source IP with transaction-scoped advisory locks; account rows are locked during credential checks. Composite indexes support security-event and session-expiry queries.
- Local-First energy data remains in the browser; none of these identity controls upload or centralize energy workspace data.
