import { expect, test } from "@playwright/test";

test("new project selects ISO 50001 and displays the created project", async ({ page }) => {
  let submittedStandard: string | undefined;
  const created: Array<{
    id: number;
    name: string;
    standard: string;
    supply_chain_position: string;
    edition: string;
    goal: string;
    target_date: string | null;
    progress: { done: number; total: number };
  }> = [];

  await page.route("**/v1/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ username: "e2e-admin", role: "admin", tenant_id: 1 }),
    });
  });

  await page.route("**/v1/standards", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{
        slug: "iso-50001",
        code: "ISO 50001",
        edition: "ISO 50001:2018 + Amd 1:2024",
        title_fa: "سیستم مدیریت انرژی",
        status: "published",
        kind: "requirements",
        certifiable: true,
        verified: true,
        verified_on: "2026-12-22",
        source: "https://www.iso.org/standard/69426.html",
        role_fa: "استاندارد الزام‌دار سیستم مدیریت انرژی",
        path_available: true,
        path_level: "detailed",
      }]),
    });
  });

  await page.route("**/v1/projects", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(created) });
      return;
    }
    if (route.request().method() === "POST") {
      const payload = route.request().postDataJSON() as {
        name: string; standard: string; supply_chain_position: string; goal: string; target_date: string | null;
      };
      submittedStandard = payload.standard;
      const project = {
        id: 501,
        ...payload,
        edition: "ISO 50001:2018 + Amd 1:2024",
        progress: { done: 0, total: 12 },
      };
      created.unshift(project);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ id: project.id }),
      });
      return;
    }
    await route.fulfill({ status: 405, body: "Method not allowed" });
  });

  await page.goto("org/projects");
  await expect(page.getByText("پروژه‌ها", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /پروژهٔ جدید/ }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("پروژهٔ جدید")).toBeVisible();
  await expect(dialog.getByText("استانداردهای دارای مسیر اجرایی قابل انتخاب‌اند؛ سایر اسناد فقط مرجع هستند.")).toBeVisible();

  const name = "پروژه آزمون انتخاب استاندارد ۵۰۰۰۱";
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
  await expect(page.getByText("ISO 50001").last()).toBeVisible();
  expect(submittedStandard).toBe("iso-50001");
  expect(created[0].supply_chain_position).toBe("steelmaking");
  expect(created).toHaveLength(1);
  expect(created[0].standard).toBe("iso-50001");
  expect(created[0].goal).toBe("implementation");
});
