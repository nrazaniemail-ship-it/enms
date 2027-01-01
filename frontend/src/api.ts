const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
export const API_CONFIGURED = import.meta.env.DEV || Boolean(API_BASE_URL);
const csrf = () => document.cookie.match(/(?:^|; )nemo_csrf=([^;]+)/)?.[1] ?? "";

/** Same-origin in local development; production uses the configured API origin. */
export function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrf());
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: "include" });
}

export type Issue = { row: number; column: string; code: string; message: string };
export type ImportResult = { rows: number; issues: Issue[]; period: [string, string] | null };

export async function validateDaily(file: File): Promise<ImportResult> {
  const body = new FormData();
  body.append("file", file);
  const res = await api("/v1/enpi/imports/daily", { method: "POST", body });
  if (res.status === 401) window.location.assign("/login");
  if (res.status === 403) throw new Error("نقش شما اجازهٔ ورود داده ندارد");
  if (!res.ok) throw new Error(`خطای سرور ${res.status}`);
  return res.json();
}
