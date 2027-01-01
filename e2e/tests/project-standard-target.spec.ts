import { expect, test } from "@playwright/test";
import { mockPortalSession } from "./auth-helpers";

test.beforeEach(async ({ page }) => { await mockPortalSession(page); });

test("project creation uses the built-in catalogue and persists locally", async ({ page }) => {
  await page.goto("org/projects");
  await expect(page.getByText("پروژه‌ها", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /پروژهٔ جدید/ }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("پروژهٔ جدید")).toBeVisible();
  await expect(dialog.getByText("استانداردهای دارای مسیر اجرایی قابل انتخاب‌اند؛ سایر اسناد فقط مرجع هستند.")).toBeVisible();

  const name = "پروژه آزمون محلی ۵۰۰۰۱";
  await dialog.getByRole("textbox").first().fill(name);
  const standard = dialog.getByRole("combobox").first();
  await standard.click();
  await page.getByText("ISO 50001 — ISO 50001:2018 + Amd 1:2024 · بسته تفصیلی", { exact: true }).click();
  const chain = dialog.getByRole("combobox").nth(1);
  await chain.click();
  await page.getByText("فولادسازی (واحد ترکیبی/نامشخص)", { exact: true }).click();
  await dialog.getByRole("button", { name: "تایید" }).click();

  await expect(page.getByText("پروژه ساخته شد")).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("nemo:club:local-first:v1") ?? "{}"));
  expect(stored.projects).toHaveLength(1);
  expect(stored.projects[0].standard).toBe("iso-50001");
  expect(stored.projects[0].supply_chain_position).toBe("steelmaking");
  expect(stored.projects[0].steps).toHaveLength(8);
});

test("center and club local workspaces remain isolated", async ({ page }) => {
  await page.goto("org/projects");
  await page.evaluate(() => localStorage.setItem("nemo:club:local-first:v1", JSON.stringify({
    version: 1, nextId: 2, projects: [{ id: 1, name: "Club only" }], boundaries: [], meters: [], readings: [], alerts: []
  })));
  await page.goto("center/settings");
  const centerData = await page.evaluate(() => localStorage.getItem("nemo:center:local-first:v1"));
  expect(centerData).toBeNull();
  const clubData = await page.evaluate(() => JSON.parse(localStorage.getItem("nemo:club:local-first:v1") ?? "{}"));
  expect(clubData.projects[0].name).toBe("Club only");
});


test("club head role is labelled as energy club manager", async ({ page }) => {
  await page.goto("org/users");
  await page.getByRole("button", { name: "پروفایل جدید" }).click();
  const dialog = page.getByRole("dialog");
  const role = dialog.getByRole("combobox").first();
  await role.focus();
  await role.press("ArrowDown");
  await expect(page.getByText("مسئول باشگاه انرژی", { exact: true })).toBeVisible();
  await expect(page.getByText("مسئول باشگاه تعالی", { exact: true })).toHaveCount(0);
});
