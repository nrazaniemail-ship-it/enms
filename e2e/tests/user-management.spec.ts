import { expect, test } from "@playwright/test";

async function createAndEditProfile(
  page: import("@playwright/test").Page,
  portal: "center" | "club",
) {
  const suffix = Date.now().toString();
  const originalName = portal === "center" ? `آزمون ارزیاب ${suffix}` : `آزمون عضو ${suffix}`;
  const editedName = `${originalName} ویرایش‌شده`;
  const email = `e2e-${portal}-${suffix}@example.test`;

  await page.goto(portal === "center" ? "center/users" : "org/users");
  await expect(page.getByRole("heading", { name: "کاربران" })).toBeVisible();

  await page.getByRole("button", { name: "پروفایل جدید" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("پروفایل جدید")).toBeVisible();
  await dialog.getByLabel("نام و نام خانوادگی").fill(originalName);
  await dialog.getByLabel("ایمیل (نام کاربری ورود)").fill(email);

  // Ant Design Select exposes its options through a popup portal. Use the
  // keyboard to choose the first valid role without coupling to popup markup.
  const roleSelect = dialog.getByRole("combobox").first();
  await roleSelect.click();
  await roleSelect.press("ArrowDown");
  await roleSelect.press("Enter");
  await expect(dialog.locator(".ant-select-selection-item").first()).not.toBeEmpty();

  if (portal === "club") {
    await dialog.getByLabel("سازمان مربوطه").fill("سازمان آزمایشی E2E");
  }
  await dialog.getByRole("button", { name: "ذخیره" }).click();
  await expect(dialog).toBeHidden();

  const profileLink = page.getByRole("button", { name: `پروفایل ${originalName}` });
  await expect(profileLink).toBeVisible();
  await profileLink.click();
  await expect(page.getByRole("heading", { name: originalName })).toBeVisible();

  await page.getByRole("button", { name: "ویرایش" }).click();
  const editDialog = page.getByRole("dialog");
  await expect(editDialog.getByText("ویرایش پروفایل")).toBeVisible();
  await editDialog.getByLabel("نام و نام خانوادگی").fill(editedName);
  await editDialog.getByRole("button", { name: "ذخیره" }).click();
  await expect(editDialog).toBeHidden();

  await expect(page.getByRole("heading", { name: editedName })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
}

test("Center users: create and edit a profile", async ({ page }) => {
  await createAndEditProfile(page, "center");
});

test("Energy Club users: create and edit a profile", async ({ page }) => {
  await createAndEditProfile(page, "club");
});
