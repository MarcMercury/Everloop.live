import { expect, test } from "@playwright/test";

test("home page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Everloop/i);
});

test("about page renders", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator("main")).toBeVisible();
});

test("login page renders", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("main")).toBeVisible();
});
