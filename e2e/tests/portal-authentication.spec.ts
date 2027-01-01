import { expect, test } from "@playwright/test";

test("portal login forces temporary-password rotation before showing workspace", async ({ page }) => {
  let authenticated = false;
  let mustChange = false;
  await page.route("**/v1/auth/me", async (route) => {
    if (!authenticated) return route.fulfill({ status: 401, body: "unauthenticated" });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: 7, username: "center-admin", email: "center-admin@example.test", role: "center_head", tenant_id: 100, portal: "center",
      must_change_password: mustChange, csrf_token: "e2e-csrf-token",
    }) });
  });
  await page.route("**/v1/auth/login", async (route) => {
    const body = route.request().postDataJSON() as { email: string; portal: string };
    expect(body.email).toBe("center-admin@example.test");
    authenticated = true;
    mustChange = true;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", email: body.email, role: "center_head", portal: "center",
      must_change_password: true, csrf_token: "e2e-csrf-token",
    }) });
  });
  await page.route("**/v1/auth/password/change", async (route) => {
    authenticated = false;
    mustChange = false;
    return route.fulfill({ status: 204 });
  });

  await page.goto("center");
  await expect(page.getByText("ورود به مرکز انرژی")).toBeVisible();
  await page.getByLabel("ایمیل").fill("center-admin@example.test");
  await page.getByLabel("رمز عبور").fill("1567");
  await page.getByRole("button", { name: "ورود" }).click();
  await expect(page.getByText("تغییر اجباری رمز عبور")).toBeVisible();
  await page.getByLabel("رمز فعلی").fill("1567");
  await page.getByLabel("رمز جدید", { exact: true }).fill("a-strong-new-password");
  await page.getByLabel("تکرار رمز جدید", { exact: true }).fill("a-strong-new-password");
  await page.getByRole("button", { name: "ثبت رمز جدید" }).click();
  await expect(page.getByText("ورود به مرکز انرژی")).toBeVisible();
});

test("a session for one portal cannot enter the other portal", async ({ page }) => {
  let authenticatedPortal: string | null = null;
  await page.route("**/v1/auth/me", async (route) => {
    if (!authenticatedPortal) return route.fulfill({ status: 401 });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      id: 1, username: "center-admin", email: "center-admin@example.test", role: "center_head", tenant_id: 100,
      portal: authenticatedPortal, must_change_password: false, csrf_token: "e2e-csrf-token",
    }) });
  });
  await page.route("**/v1/auth/login", async (route) => {
    const body = route.request().postDataJSON() as { email: string; portal: string };
    expect(body.email).toBe("center-admin@example.test");
    authenticatedPortal = body.portal;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", email: body.email, role: "center_head", portal: body.portal,
      must_change_password: false, csrf_token: "e2e-csrf-token",
    }) });
  });

  await page.goto("center");
  await expect(page.getByText("ورود به مرکز انرژی")).toBeVisible();
  await page.getByLabel("ایمیل").fill("center-admin@example.test");
  await page.getByLabel("رمز عبور").fill("secure-password");
  await page.getByRole("button", { name: "ورود" }).click();
  await expect(page.getByText("مرکز انرژی", { exact: true }).first()).toBeVisible();
  await page.goto("club");
  await expect(page.getByText("ورود به باشگاه انرژی")).toBeVisible();
});
test("portal administrator can reset only the current portal credentials", async ({ page }) => {
  const { mockPortalSession } = await import("./auth-helpers");
  await mockPortalSession(page);
  let resetCalled = false;
  await page.route("**/v1/users/password/reset-all", async (route) => {
    resetCalled = true;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      reset_count: 3, portal: "club", must_change_password: true,
    }) });
  });

  await page.goto("org/users");
  await page.getByRole("button", { name: "بازنشانی رمز همه کاربران" }).click();
  await expect(page.getByText("نشست‌های فعال بسته می‌شوند و همه کاربران باید در ورود بعدی رمز را تغییر دهند.")).toBeVisible();
  await page.getByRole("button", { name: "تأیید بازنشانی" }).click();
  await expect.poll(() => resetCalled).toBe(true);
  await expect(page).toHaveURL(/\/enms\/$/);
});
