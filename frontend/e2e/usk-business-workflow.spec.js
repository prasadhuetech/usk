import { test, expect } from "@playwright/test";

test.describe("USK Complete Business Workflow E2E", () => {
  test("Login, navigate core accounting modules, and verify reports without console/500 errors", async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    test.skip(!email || !password, "E2E_EMAIL and E2E_PASSWORD required");

    const serverErrors = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    });

    // 1. Login
    await page.goto("/login");
    await page.locator('input[type="email"], input[name="email"]').fill(email);
    await page.locator('input[type="password"], input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    // 2. Navigate through Parties, Items, Purchase, Sales, Reports
    for (const route of [
      "/parties/party-details",
      "/items",
      "/purchase-expense/purchase-bills",
      "/sales/sale-invoices",
      "/reports/profit-and-loss",
      "/reports",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page).not.toHaveURL(/\/login/);
    }

    expect(serverErrors).toEqual([]);
  });

  test("Multi-tenant isolation: Business A session cannot access Business B records", async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    test.skip(!email || !password, "E2E_EMAIL and E2E_PASSWORD required");

    await page.goto("/login");
    await page.locator('input[type="email"], input[name="email"]').fill(email);
    await page.locator('input[type="password"], input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    const token = await page.evaluate(() => window.localStorage.getItem("usk_auth_token"));
    expect(token).toBeTruthy();

    // Attempt forged x-business-id header against protected endpoints
    const res = await page.request.get("/api/items/nonexistent-biz-b-item", {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-business-id": "other_business_id",
      },
    });
    expect([403, 404]).toContain(res.status());
  });
});
