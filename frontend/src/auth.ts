import type { AuthProvider } from "@refinedev/core";
import { API_CONFIGURED, api, setCsrfToken } from "./api";

export interface NemoIdentity {
  id: string;
  username: string;
  display_name?: string;
  email?: string;
  role: "admin" | "energy_manager" | "plant_engineer" | "operator" | "auditor" | "executive" | "club_head" | "center_head" | "lead_assessor" | "assessor" | "center_staff" | "excellence_officer" | "declaration_editor";
  tenant_id: number;
  portal: "center" | "club";
  must_change_password: boolean;
}

async function readIdentity(): Promise<NemoIdentity | null> {
  if (!API_CONFIGURED) return null;
  const response = await api("/v1/auth/me");
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("دریافت هویت ناموفق بود (" + response.status + ")");
  const data = await response.json() as Omit<NemoIdentity, "id"> & { csrf_token?: string };
  setCsrfToken(data.csrf_token ?? "");
  return { ...data, id: data.username };
}

/** Real cookie-session authentication. Backend remains the authority for identity and permissions. */
export const authProvider: AuthProvider = {
  login: async ({ username, password, portal = "club" }) => {
    if (!API_CONFIGURED) return { success: false, error: { name: "API_NOT_CONFIGURED", message: "نشانی Backend تنظیم نشده است" } };
    const response = await api("/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password, portal }) });
    if (!response.ok) {
      const message = response.status === 429 ? "تعداد تلاش‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید" : "نام کاربری یا رمز عبور معتبر نیست";
      return { success: false, error: { name: "LOGIN_FAILED", message } };
    }
    return { success: true, redirectTo: portal === "center" ? "/center" : "/club" };
  },
  logout: async () => {
    if (API_CONFIGURED) {
      const response = await api("/v1/auth/logout", { method: "POST" });
      if (!response.ok && response.status !== 401) return { success: false, error: { name: "LOGOUT_FAILED", message: "خروج از سامانه انجام نشد" } };
    }
    return { success: true, redirectTo: "/login" };
  },
  check: async () => {
    if (!API_CONFIGURED) return { authenticated: false, redirectTo: "/login" };
    try { return await readIdentity() ? { authenticated: true } : { authenticated: false, redirectTo: "/login" }; }
    catch { return { authenticated: false, redirectTo: "/login" }; }
  },
  getIdentity: async () => {
    const identity = await readIdentity();
    if (!identity) throw new Error("نشست معتبر نیست");
    return identity;
  },
  onError: async (error) => {
    const status = (error as { statusCode?: number; status?: number }).statusCode ?? (error as { status?: number }).status;
    if (status === 401) return { logout: true, redirectTo: "/login", error };
    if (status === 403) return { error, message: "برای انجام این عملیات مجوز کافی ندارید" };
    return { error };
  },
};