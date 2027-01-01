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
    const body = route.request().postDataJSON() as { username: string; portal: string };
    expect(body.username).toBe("center-admin");
    authenticated = true;
    mustChange = true;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", role: "center_head", portal: "center",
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
  await page.getByLabel("نام کاربری").fill("center-admin");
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
    const body = route.request().postDataJSON() as { username: string; portal: string };
    expect(body.username).toBe("center-admin");
    authenticatedPortal = body.portal;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      username: "center-admin", role: "center_head", portal: body.portal,
      must_change_password: false, csrf_token: "e2e-csrf-token",
    }) });
  });

  await page.goto("center");
  await expect(page.getByText("ورود به مرکز انرژی")).toBeVisible();
  await page.getByLabel("نام کاربری").fill("center-admin");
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
      reset_count: 3, recovery_emails_queued: 3, portal: "club", must_change_password: true,
    }) });
  });

  await page.goto("org/users");
  await page.getByRole("button", { name: "بازنشانی رمز همه کاربران" }).click();
  await expect(page.getByText("نشست‌های فعال بسته می‌شوند و همه کاربران باید در ورود بعدی رمز را تغییر دهند.")).toBeVisible();
  await page.getByRole("button", { name: "تأیید بازنشانی" }).click();
  await expect.poll(() => resetCalled).toBe(true);
  await expect(page).toHaveURL(/\/enms\/$/);
});

test("activation email link lets a user set a password without exposing the token in an API response", async ({ page }) => {
  let received: { token: string; new_password: string } | null = null;
  await page.route("**/v1/auth/recovery/redeem", async (route) => {
    received = route.request().postDataJSON() as { token: string; new_password: string };
    return route.fulfill({ status: 204 });
  });
  await page.goto("reset-password?purpose=activation#token=opaque-one-time-token-value");
  await page.locator("#new_password").fill("new-strong-password-2027");
  await page.locator("#confirm_password").fill("new-strong-password-2027");
  await page.getByRole("button", { name: "ثبت رمز جدید" }).click();
  await expect(page.getByText("رمز عبور با موفقیت ثبت شد.")).toBeVisible();
  expect(received).toEqual({ token: "opaque-one-time-token-value", new_password: "new-strong-password-2027" });
  await expect(page).not.toHaveURL(/token=/);
});

test("email change link verifies ownership without asking for a password", async ({ page }) => {
  let received: { token: string } | null = null;
  await page.route("**/v1/auth/email/change/confirm", async (route) => {
    received = route.request().postDataJSON() as { token: string };
    return route.fulfill({ status: 204 });
  });
  await page.goto("reset-password?purpose=email_change#token=email-verification-token");
  await page.getByRole("button", { name: "تأیید نشانی ایمیل" }).click();
  await expect(page.getByText("نشانی ایمیل با موفقیت تأیید شد.")).toBeVisible();
  expect(received).toEqual({ token: "email-verification-token" });
  await expect(page).not.toHaveURL(/token=/);
});

test("user provisioning keeps username distinct from contact email and never shows raw activation tokens", async ({ page }) => {
  const { mockPortalSession } = await import("./auth-helpers");
  await mockPortalSession(page);
  let requestBody: { username: string; display_name: string; email: string; role: string } | null = null;
  await page.route("**/v1/users", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requestBody = route.request().postDataJSON() as { username: string; display_name: string; email: string; role: string };
    return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({
      id: 42, username: requestBody.username, display_name: requestBody.display_name, email: requestBody.email, role: requestBody.role,
      portal: "club", is_active: true, must_change_password: true,
      activation_email_queued: true, expires_in_seconds: 1200,
    }) });
  });
  await page.goto("org/users");
  await page.getByRole("button", { name: "پروفایل جدید" }).click();
  await expect(page.locator(".ant-select-selection-item").filter({ hasText: "تدوینگر اظهارنامه" })).toBeVisible();
  await page.getByLabel("نام و نام خانوادگی").fill("کاربر آزمایشی");
  await page.getByLabel("نام کاربری ورود").fill("steel.operator");
  await page.getByLabel("ایمیل تماس و دریافت دعوت‌نامه").fill("operator@example.test");
  await page.getByLabel("سازمان مربوطه").fill("کارخانه آزمایشی");
  await page.getByLabel("کد ملی").fill("1234567890");
  await page.locator(".ant-select").first().click();
  await page.getByText("تدوینگر اظهارنامه", { exact: true }).last().click();
  await page.getByRole("button", { name: "ذخیره" }).click();
  if (!requestBody) {
    const errors = await page.locator(".ant-form-item-explain-error").allTextContents();
    throw new Error("Account form did not submit: " + errors.join(" | "));
  }
  await expect(page.locator(".ant-modal-confirm-title")).toHaveText("حساب ایجاد شد");
  expect(requestBody).toEqual({ username: "steel.operator", display_name: "کاربر آزمایشی", email: "operator@example.test", role: "declaration_editor" });
  await expect(page.getByText(/توکن فعال‌سازی در رابط کاربری یا پاسخ API نمایش داده نمی‌شود/)).toBeVisible();
  await expect(page.getByText("کپی کد فعال‌سازی")).toHaveCount(0);
});

test("password recovery request accepts username or registered email without account enumeration", async ({ page }) => {
  await page.route("**/v1/auth/me", (route) => route.fulfill({ status: 401 }));
  let identifier = "";
  await page.route("**/v1/auth/recovery/request", async (route) => {
    identifier = (route.request().postDataJSON() as { identifier: string }).identifier;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      message: "If the account is eligible, recovery instructions will be sent to its registered email.",
    }) });
  });
  await page.goto("center");
  await page.getByRole("button", { name: "فراموشی رمز عبور؟" }).click();
  await page.getByLabel("نام کاربری یا ایمیل ثبت‌شده").fill("steel.operator");
  await page.getByRole("button", { name: "ارسال راهنمای بازیابی" }).click();
  await expect(page.getByText(/اگر حساب واجد شرایط باشد/)).toBeVisible();
  expect(identifier).toBe("steel.operator");
});

test("email change requires current password and sends verification to the new address", async ({ page }) => {
  const { mockPortalSession } = await import("./auth-helpers");
  await mockPortalSession(page);
  let requestBody: { current_password: string; new_email: string } | null = null;
  await page.route("**/v1/auth/email/change/request", async (route) => {
    requestBody = route.request().postDataJSON() as { current_password: string; new_email: string };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verification_email_queued: true, expires_in_seconds: 1200 }) });
  });
  await page.goto("org/dashboard");
  await page.getByRole("button", { name: "تغییر ایمیل" }).click();
  await page.getByLabel("رمز فعلی").fill("current-password");
  await page.getByLabel("ایمیل جدید").fill("new-contact@example.test");
  await page.getByRole("button", { name: "ارسال پیوند تأیید" }).click();
  await expect(page.locator(".ant-modal-confirm-title")).toHaveText("پیوند تأیید ارسال شد");
  expect(requestBody).toEqual({ current_password: "current-password", new_email: "new-contact@example.test" });
});
