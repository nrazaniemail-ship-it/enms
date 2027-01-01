import type { AuthProvider } from "@refinedev/core";

/**
 * TEMPORARY DEMO MODE: frontend authentication is bypassed so the UI can be
 * explored without login. This does not disable or weaken backend API security.
 * Replace this provider with the production identity provider before deployment
 * to any environment containing real or sensitive data.
 */
export const authProvider: AuthProvider = {
  login: async () => ({ success: true, redirectTo: "/org/projects" }),
  logout: async () => ({ success: true, redirectTo: "/org/projects" }),
  check: async () => ({ authenticated: true }),
  getIdentity: async () => ({ id: "demo-user", name: "کاربر نمایشی", role: "admin" }),
  onError: async (error) => ({ error }),
};
