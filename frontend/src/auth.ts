import type { AuthProvider } from "@refinedev/core";
import { API_CONFIGURED, api } from "./api";

export const authProvider: AuthProvider = {
  login: async (values) => {
    if (!API_CONFIGURED) return { success: false, error: { name: "Backend تنظیم نشده", message: "برای فعال شدن ورود، نشانی سرویس Backend باید در تنظیمات انتشار ثبت شود." } };
    const res = await api("/v1/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
    });
    if (res.ok) return { success: true, redirectTo: "/org/projects" };
    const message = res.status === 429 ? "تلاش‌های زیادی ثبت شده؛ بعداً دوباره امتحان کنید"
      : "نام کاربری یا رمز درست نیست، یا حساب موقتاً قفل است";
    return { success: false, error: { name: "ورود انجام نشد", message } };
  },
  logout: async () => {
    if (!API_CONFIGURED) return { success: true, redirectTo: "/login" };
    const res = await api("/v1/auth/logout", { method: "POST" });
    if (!res.ok && res.status !== 401) return { success: false };
    return { success: true, redirectTo: "/login" };
  },
  check: async () => {
    if (!API_CONFIGURED) return { authenticated: false, redirectTo: "/login" };
    const res = await api("/v1/auth/me");
    return res.ok ? { authenticated: true } : { authenticated: false, redirectTo: "/login" };
  },
  getIdentity: async () => (await api("/v1/auth/me")).json(),
  onError: async (error) => ({ error }),
};
