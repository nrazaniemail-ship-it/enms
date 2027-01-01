import { localFirstFetch } from "./localFirst";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
// GitHub Pages is a static host, never a valid authentication API origin.
const IS_GITHUB_PAGES_ORIGIN = /https?:\\/\\/[^/]+\\.github\\.io(?:\\/|$)/i.test(API_BASE_URL);
export const API_CONFIGURED = import.meta.env.DEV || Boolean(API_BASE_URL && !IS_GITHUB_PAGES_ORIGIN);
let csrfToken = "";
export function setCsrfToken(value: string) { csrfToken = value; }
const csrf = () => csrfToken;

/** Local-first mode: domain data is stored in browser storage, never sent to a remote API. */
export function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrf());
  if (/^\/v1\/(standards|projects|daily-energy)(\/|$)/.test(path) || path === "/v1/enpi/boundaries" || path === "/v1/policy") return localFirstFetch(path, init);
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: "include" });
}

export type Issue = { row: number; column: string; code: string; message: string };
export type ImportResult = { rows: number; issues: Issue[]; period: [string, string] | null };

export async function validateDaily(file: File): Promise<ImportResult> {
  throw new Error(`ورود فایل در حالت محلی هنوز فعال نیست: ${file.name}`);
}
