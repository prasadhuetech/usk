import { test, expect } from "@playwright/test";

test.describe("USK Core E2E Workflows", () => {
  test("Login page loads without console or 401 network errors", async ({ page }) => {
    const consoleErrors = [];
    const unauthorizedResponses = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() === 401) unauthorizedResponses.push(`${res.request().method()} ${res.url()}`);
    });
    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(page.locator("form")).toBeVisible();
    expect(unauthorizedResponses).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("Unauthenticated access to /dashboard redirects to /login without 401 errors", async ({ page }) => {
    const unauthorizedResponses = [];
    page.on("response", (res) => {
      if (res.status() === 401) unauthorizedResponses.push(`${res.request().method()} ${res.url()}`);
    });
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
    expect(unauthorizedResponses).toEqual([]);
  });

  test("Invalid/expired token cannot access protected /dashboard", async ({ page }) => {
    await page.goto("/login");
    await page.evaluate(() => {
      window.localStorage.setItem("usk_auth_token", "invalid.expired.token");
    });
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });

  test("Authenticated login, session restoration, logout, and post-logout redirect", async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E tests");

    await page.goto("/login");
    await page.locator('input[type="email"], input[name="email"]').fill(email);
    await page.locator('input[type="password"], input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    // Session restoration on reload
    await page.reload({ waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    // Clear token (logout) and verify protected route redirects
    await page.evaluate(() => window.localStorage.removeItem("usk_auth_token"));
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
  });
});
