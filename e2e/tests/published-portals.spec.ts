import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

type Diagnostic = { kind: string; message: string; url?: string; status?: number };
const diagnostics = new Map<Page, Diagnostic[]>();

function observe(page: Page) {
  const entries: Diagnostic[] = [];
  diagnostics.set(page, entries);
  page.on("console", (message) => {
    if (message.type() === "error") entries.push({ kind: "console", message: message.text() });
  });
  page.on("pageerror", (error) => entries.push({ kind: "pageerror", message: error.message }));
  page.on("requestfailed", (request) => entries.push({
    kind: "requestfailed",
    message: request.failure()?.errorText ?? "request failed",
    url: request.url(),
  }));
  page.on("response", (response) => {
    if (response.status() >= 400) entries.push({
      kind: "http",
      message: response.statusText(),
      url: response.url(),
      status: response.status(),
    });
  });
}

test.afterEach(async ({ page }, testInfo) => {
  const entries = diagnostics.get(page) ?? [];
  mkdirSync(testInfo.outputDir, { recursive: true });
  appendFileSync(join(testInfo.outputDir, "diagnostics.jsonl"), JSON.stringify({
    test: testInfo.title,
    status: testInfo.status,
    diagnostics: entries,
  }) + "\n");
  if (entries.length) {
    await testInfo.attach("browser-diagnostics", {
      body: Buffer.from(JSON.stringify(entries, null, 2)),
      contentType: "application/json",
    });
  }
});

test("landing page loads and both portal entry buttons navigate", async ({ page }) => {
  observe(page);
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "نمو | مدیریت انرژی" })).toBeVisible();
  const center = page.getByRole("button", { name: "ورود به مرکز انرژی" });
  const club = page.getByRole("button", { name: "ورود به باشگاه انرژی" });
  await expect(center).toBeVisible();
  await expect(club).toBeVisible();

  await center.click();
  await expect(page).toHaveURL(/\/center$/);
  await expect(page.getByRole("heading", { name: "مرکز انرژی" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "ارزیابی‌ها" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "کاربران مرکز" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "تنظیمات مرکز" })).toBeVisible();

  await page.goto("./");
  const clubEntry = page.getByRole("button", { name: "ورود به باشگاه انرژی" });
  await clubEntry.click();
  await expect(page).toHaveURL(/\/org\/dashboard$/);
  await expect(page.getByText("باشگاه انرژی").first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "داشبورد" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "پرونده‌های پیاده‌سازی" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "کاتالوگ استانداردها" })).toBeVisible();
});

const directRoutes = [
  { path: "/center", expected: /\/center$/, heading: "مرکز انرژی" },
  { path: "/center/assessments", expected: /\/center\/assessments$/, text: "ارزیابی‌ها" },
  { path: "/center/users", expected: /\/center\/users$/, text: "کاربران" },
  { path: "/center/settings", expected: /\/center\/settings$/, text: "تنظیمات مرکز" },
  { path: "/org/dashboard", expected: /\/org\/dashboard$/, text: "داشبورد" },
  { path: "/org/projects", expected: /\/org\/projects$/, text: "پرونده‌های پیاده‌سازی" },
  { path: "/org/standards", expected: /\/org\/standards$/, text: "کاتالوگ استانداردها" },
  { path: "/org/bills", expected: /\/org\/bills$/, text: "قبض‌ها" },
  { path: "/org/settings", expected: /\/org\/settings$/, text: "تنظیمات باشگاه" },
];

for (const route of directRoutes) {
  test(`direct navigation: ${route.path}`, async ({ page }) => {
    observe(page);
    await page.goto(route.path.slice(1));
    await expect(page).toHaveURL(route.expected);
    if ("heading" in route) await expect(page.getByRole("heading", { name: route.heading })).toBeVisible();
    else await expect(page.getByText(route.text).first()).toBeVisible();
  });
}

test("legacy club entry redirects to dashboard", async ({ page }) => {
  observe(page);
  await page.goto("club");
  await expect(page).toHaveURL(/\/org\/dashboard$/);
  await expect(page.getByText("داشبورد").first()).toBeVisible();
});
