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
  await expect(dialog.locator(".ant-select-selection-item").first()).toBeVisible();

  if (portal === "club") {
    await dialog.getByLabel("سازمان مربوطه").fill("سازمان آزمایشی E2E");
  }
  await dialog.getByRole("button", { name: "ذخیره" }).click();
  await page.waitForTimeout(300);
  if (await dialog.isVisible()) {
    const debug = {
      portal,
      validationErrors: await dialog.locator(".ant-form-item-explain-error").allTextContents(),
      notices: await page.locator(".ant-message-notice-content").allTextContents(),
      inputs: await dialog.locator("input").evaluateAll((els) => els.map((el) => ({
        id: (el as HTMLInputElement).id,
        value: (el as HTMLInputElement).value,
        name: (el as HTMLInputElement).name,
      }))),
      selected: await dialog.locator(".ant-select-selection-item").allTextContents(),
    };
    console.log("USER_FORM_DEBUG", JSON.stringify(debug));
  }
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
