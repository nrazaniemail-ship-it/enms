const csrf = () => document.cookie.match(/(?:^|; )nemo_csrf=([^;]+)/)?.[1] ?? "";

/** Same-origin API call: session travels in an HttpOnly cookie, tenant is decided by the server. */
export function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrf());
  return fetch(path, { ...init, headers });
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
