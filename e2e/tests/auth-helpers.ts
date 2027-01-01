import type { Page } from "@playwright/test";

/** Stub only identity endpoints; Local-First domain requests continue to the real frontend code. */
export async function mockPortalSession(page: Page) {
  await page.route("**/v1/auth/me", async (route) => {
    const currentPath = new URL(page.url()).pathname;
    const portal = currentPath.includes("/center") ? "center" : "club";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: portal === "center" ? 2 : 1,
        username: portal === "center" ? "center-e2e" : "club-e2e",
        role: portal === "center" ? "center_head" : "admin",
        tenant_id: portal === "center" ? 100 : 200,
        portal,
        must_change_password: false,
        csrf_token: "e2e-csrf-token",
      }),
    });
  });
  await page.route("**/v1/auth/logout", (route) => route.fulfill({ status: 204 }));
}
