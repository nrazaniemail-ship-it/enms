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
  // Wait for Ant Design Modal afterOpenChange to reset and initialize its form.
  await page.waitForTimeout(500);
  await dialog.getByLabel("نام و نام خانوادگی").fill(originalName);
  await dialog.getByLabel("ایمیل (نام کاربری ورود)").fill(email);
  await expect(dialog.getByLabel("نام و نام خانوادگی")).toHaveValue(originalName);
  await expect(dialog.getByLabel("ایمیل (نام کاربری ورود)")).toHaveValue(email);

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
  await page.waitForTimeout(500);
  await editDialog.getByLabel("نام و نام خانوادگی").fill(editedName);
  await expect(editDialog.getByLabel("نام و نام خانوادگی")).toHaveValue(editedName);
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
