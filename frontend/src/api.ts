import { localFirstFetch } from "./localFirst";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
// GitHub Pages is a static host, never a valid authentication API origin.
const IS_GITHUB_PAGES_ORIGIN = /\.github\.io(?:\/|$)/i.test(API_BASE_URL);
export const API_CONFIGURED = import.meta.env.DEV || Boolean(API_BASE_URL && !IS_GITHUB_PAGES_ORIGIN);
let csrfToken = "";
let lastSessionRotationAt = 0;
let rotationInFlight: Promise<void> | null = null;
export function setCsrfToken(value: string) { csrfToken = value; }
const csrf = () => csrfToken;

/** Local-first energy data stays in browser storage; auth remains a separate Backend service. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  if (/^\/v1\/(standards|projects|daily-energy)(\/|$)/.test(path) || path === "/v1/enpi/boundaries" || path === "/v1/policy") {
    return localFirstFetch(path, init);
  }
  if (!API_CONFIGURED) {
    return new Response(JSON.stringify({ detail: "Backend API is not configured; GitHub Pages is static hosting." }), {
      status: 503, headers: { "Content-Type": "application/json" },
    });
  }

  const isSessionLifecycle = path === "/v1/auth/login" || path === "/v1/auth/logout"
    || path === "/v1/auth/logout-all" || path === "/v1/auth/session/rotate"
    || path === "/v1/auth/password/change" || path.startsWith("/v1/auth/recovery/")
    || path === "/v1/auth/email/change/confirm";
  if (!isSessionLifecycle && lastSessionRotationAt > 0 && Date.now() - lastSessionRotationAt >= 5 * 60_000) {
    if (!rotationInFlight) {
      rotationInFlight = (async () => {
        try {
          const rotation = await fetch(`${API_BASE_URL}/v1/auth/session/rotate`, {
            method: "POST", headers: { "X-CSRF-Token": csrf() }, credentials: "include",
          });
          if (rotation.ok) {
            const data = await rotation.json() as { csrf_token?: string };
            if (data.csrf_token) csrfToken = data.csrf_token;
            lastSessionRotationAt = Date.now();
          } else if (rotation.status === 403 || rotation.status === 409) {
            // Restricted or concurrently rotated sessions are retried later, not on every request.
            lastSessionRotationAt = Date.now();
          } else if (rotation.status === 401) {
            lastSessionRotationAt = 0;
          }
        } catch {
          // The actual request below remains authoritative; a failed rotation never grants access.
        }
      })().finally(() => { rotationInFlight = null; });
    }
    if (rotationInFlight) await rotationInFlight;
  }

  const headers = new Headers(init.headers);
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrf());
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: "include" });
  if (path === "/v1/auth/login") {
    if (response.ok) lastSessionRotationAt = Date.now();
    else lastSessionRotationAt = 0;
  }
  if ((path === "/v1/auth/logout" || path === "/v1/auth/logout-all"
       || path === "/v1/auth/password/change" || path === "/v1/auth/recovery/redeem") && response.ok) {
    lastSessionRotationAt = 0;
    csrfToken = "";
  }
  return response;
}

export type Issue = { row: number; column: string; code: string; message: string };
export type ImportResult = { rows: number; issues: Issue[]; period: [string, string] | null };

export async function validateDaily(file: File): Promise<ImportResult> {
  throw new Error(`ورود فایل در حالت محلی هنوز فعال نیست: ${file.name}`);
}
