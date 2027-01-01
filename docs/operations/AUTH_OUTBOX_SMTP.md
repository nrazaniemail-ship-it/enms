# Native authentication email and secret configuration

The authentication API deliberately does not return activation, recovery, or email-verification tokens. It stores only token hashes on the user record and queues an encrypted message in `auth_outbox` in the same database transaction as the account change.

## Required Backend runtime settings

Configure these values in the Backend Secret Manager / runtime environment. Never commit them, place them in Vite variables, or send them in chat.

- `EMP_AUTH_THROTTLE_KEY`: independent high-entropy HMAC key used to derive distributed login buckets from normalized username + source IP. Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
- `EMP_OUTBOX_ENCRYPTION_KEY`: Fernet key used to encrypt outbox payloads at rest. Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
- `EMP_PUBLIC_APP_URL`: public HTTPS origin plus deployment base path, for example `https://example.org/nemo`. HTTP and localhost are rejected for emailed bearer links.
- `EMP_SMTP_HOST`, `EMP_SMTP_PORT` (default 587), `EMP_SMTP_USERNAME`, `EMP_SMTP_PASSWORD`, `EMP_SMTP_FROM`. STARTTLS is enabled by default; authenticated SMTP without STARTTLS is rejected.
- `EMP_MFA_ENCRYPTION_KEY`: required when TOTP is enabled; keep it independent from the frontend.
- `EMP_DATABASE_URL`: PostgreSQL connection string for production.

The test suite injects test-only keys. Those values are not production credentials.

## Worker

Run the durable SMTP worker as a separately supervised Backend process:

```bash
cd backend
python -m app.auth.outbox_worker
```

The worker claims pending rows with database row locks, sends SMTP messages, records delivery, and retries transient failures with exponential backoff. Delivery is at-least-once: SMTP acceptance followed by a process crash before commit can cause a duplicate email. Consumers must treat the activation/recovery token as single-use.

Monitor `auth_outbox.status`, `attempts`, `last_error`, and age of pending rows. Do not log decrypted payloads or raw tokens.

## Deployment boundary

GitHub Pages hosts only the static frontend. It cannot execute this API or SMTP worker. Configure a separately hosted Backend and its PostgreSQL database before enabling account invitations, password recovery, email changes, or login in a live deployment. The frontend's `VITE_API_BASE_URL` must point to that HTTPS API origin, not to the Pages site.
