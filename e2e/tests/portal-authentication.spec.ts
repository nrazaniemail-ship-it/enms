import { expect, test } from "@playwright/test";

test("portal login forces temporary-password rotation before showing workspace", async ({ page }) => {
  let authenticated = false;
  let mustChange = false;
  let portal = "center";
  await page.route("**/v1/auth/me", async (route) => {
    if (!authenticated) return route.fulfill({ status: 401, body: "unauthenticated" });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: 7, username: "center-admin", role: "center_head", tenant_id: 100, portal, must_change_password: mustChange,
    }) });
  });
  await page.route("**/v1/auth/login", async (route) => {
    const body = route.request().postDataJSON() as { portal: string; password: string };
    portal = body.portal;
    authenticated = true;
    mustChange = true;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", role: "center_head", portal, must_change_password: true,
    }), headers: { "set-cookie": "nemo_csrf=test-token; Path=/; SameSite=Lax" } });
  });
  await page.route("**/v1/auth/password/change", async (route) => {
    authenticated = false;
    mustChange = false;
    return route.fulfill({ status: 204, headers: { "set-cookie": "nemo_csrf=; Path=/; Max-Age=0" } });
  });

  await page.goto("center");
  await expect(page.getByRole("heading", { name: "ورود به مرکز انرژی" })).toBeVisible();
  await page.getByLabel("نام کاربری").fill("center-admin");
  await page.getByLabel("رمز عبور").fill("1567");
  await page.getByRole("button", { name: "ورود" }).click();
  await expect(page.getByText("تغییر اجباری رمز عبور")).toBeVisible();
  await page.getByLabel("رمز فعلی").fill("1567");
  await page.getByLabel("رمز جدید").fill("a-strong-new-password");
  await page.getByLabel("تکرار رمز جدید").fill("a-strong-new-password");
  await page.getByRole("button", { name: "ثبت رمز جدید" }).click();
  await expect(page.getByRole("heading", { name: "ورود به مرکز انرژی" })).toBeVisible();
});

test("a session for one portal cannot enter the other portal", async ({ page }) => {
  let authenticatedPortal: string | null = null;
  await page.route("**/v1/auth/me", async (route) => {
    if (!authenticatedPortal) return route.fulfill({ status: 401 });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: 1, username: "center-admin", role: "center_head", tenant_id: 100,
      portal: authenticatedPortal, must_change_password: false,
    }) });
  });
  await page.route("**/v1/auth/login", async (route) => {
    const body = route.request().postDataJSON() as { portal: string };
    authenticatedPortal = body.portal;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", role: "center_head", portal: body.portal, must_change_password: false,
    }) });
  });
  await page.goto("center");
  await page.getByLabel("نام کاربری").fill("center-admin");
  await page.getByLabel("رمز عبور").fill("secure-password");
  await page.getByRole("button", { name: "ورود" }).click();
  await expect(page.getByText("مرکز انرژی", { exact: true }).first()).toBeVisible();
  await page.goto("club");
  await expect(page.getByRole("heading", { name: "ورود به باشگاه انرژی" })).toBeVisible();
});
