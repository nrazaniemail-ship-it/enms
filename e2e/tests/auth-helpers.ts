import type { Page } from "@playwright/test";

/** The UI E2E suite stubs only identity transport; Local-First domain APIs stay real in the browser. */
export async function mockPortalSession(page: Page) {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/v1/auth/me") {
      const referer = route.request().headers().referer ?? "";
      const portal = referer.includes("/center") ? "center" : "club";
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
    }
    if (url.pathname === "/v1/auth/logout") return route.fulfill({ status: 204 });
    return route.continue();
  });
}
