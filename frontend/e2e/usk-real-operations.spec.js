import { test, expect } from "@playwright/test";

test.describe("USK Real Business Operations E2E", () => {
  test("Purchase (20 @ 10), Sale (5 @ 20 + 18% GST, paid 50), Reports, and Sale Deletion Reversal", async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    test.skip(!email || !password, "E2E_EMAIL and E2E_PASSWORD required");

    const ts = Date.now();
    const supplierName = `E2E Supplier ${ts}`;
    const customerName = `E2E Customer ${ts}`;
    const itemName = `E2E Audit Widget ${ts}`;

    await page.goto("/login");
    await page.locator('input[type="email"], input[name="email"]').fill(email);
    await page.locator('input[type="password"], input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    const token = await page.evaluate(() => window.localStorage.getItem("usk_auth_token"));
    expect(token).toBeTruthy();

    // 1. Create Supplier and Customer via /parties/party-details UI
    await page.goto("/parties/party-details", { waitUntil: "networkidle" });
    for (const pName of [supplierName, customerName]) {
      await page.getByRole("button", { name: /Add Party/i }).first().click();
      const partyNameInput = page.locator('input[placeholder*="Party Name" i], input[name="partyName"]').last();
      await expect(partyNameInput).toBeVisible({ timeout: 5000 });
      await partyNameInput.fill(pName);
      await page.getByRole("button", { name: /^Save$/i }).last().click();
      await expect(page.getByText(pName).first()).toBeVisible({ timeout: 5000 });
    }

    // 2. Create Item via /items UI
    await page.goto("/items", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Add Item/i }).first().click();
    const itemNameInput = page.locator('input[placeholder*="Item Name" i], input[name="name"]').last();
    await expect(itemNameInput).toBeVisible({ timeout: 5000 });
    await itemNameInput.fill(itemName);
    await page.getByRole("button", { name: /^Save$/i }).last().click();
    await expect(page.getByText(itemName).first()).toBeVisible({ timeout: 5000 });

    // 3. Record Purchase: 20 units @ ₹10 = ₹200
    await page.goto("/purchase-expense/purchase-bills/new", { waitUntil: "networkidle" });
    await page.locator('input[placeholder="Search by Name/Phone *"]').fill(supplierName);
    await page.getByText(supplierName).last().click({ timeout: 5000 }).catch(() => {});

    const pRow = page.locator("tbody tr").first();
    const pInputs = pRow.locator("input");
    await pInputs.nth(0).fill(itemName);
    await page.getByText(itemName).last().click({ timeout: 5000 }).catch(() => {});
    await pInputs.nth(2).fill("20");
    await pInputs.nth(3).fill("10");

    const [purchaseRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/transactions") && r.request().method() === "POST"),
      page.getByRole("button", { name: /^Save$/i }).last().click(),
    ]);
    expect(purchaseRes.ok()).toBeTruthy();
    const purchaseBody = await purchaseRes.json();
    const purchaseTxn = purchaseBody.transaction || purchaseBody.data || purchaseBody;
    const purchaseId = purchaseTxn.id;
    expect(Number(purchaseTxn.total_amount ?? purchaseTxn.totalAmount ?? purchaseTxn.total ?? 0)).toBe(200);

    // Verify item stock = 20 via API
    const itemsAfterPurchase = await page.request.get("/api/items?limit=all", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const itemsList1 = await itemsAfterPurchase.json();
    const arr1 = Array.isArray(itemsList1) ? itemsList1 : itemsList1.items || itemsList1.data || [];
    const createdItem1 = arr1.find((it) => it.name === itemName);
    expect(createdItem1).toBeTruthy();
    expect(Number(createdItem1.current_stock ?? createdItem1.currentStock ?? createdItem1.stock ?? 0)).toBe(20);

    // 4. Record Sale: 5 units @ ₹20 + 18% GST = ₹118, partial payment ₹50
    await page.goto("/sales/sale-invoices/new", { waitUntil: "networkidle" });
    await page.locator('input[placeholder="Search by Name/Phone *"]').fill(customerName);
    await page.getByText(customerName).last().click({ timeout: 5000 }).catch(() => {});

    const sRow = page.locator("tbody tr").first();
    const sInputs = sRow.locator("input");
    await sInputs.nth(0).fill(itemName);
    await page.getByText(itemName).last().click({ timeout: 5000 }).catch(() => {});
    await sInputs.nth(2).fill("5");
    await sInputs.nth(3).fill("20");
    // Select 18% GST in the row's second <select>
    const taxSelect = sRow.locator("select").nth(1);
    const gst18Option = await taxSelect.locator("option").evaluateAll((opts) => {
      const match = opts.find((o) => /18/.test(o.textContent || "") || /18/.test(o.value || ""));
      return match ? match.value : null;
    });
    if (gst18Option) await taxSelect.selectOption(gst18Option);

    // Check Received checkbox and fill partial payment ₹50
    const receivedCheckbox = page.locator('input[type="checkbox"]').last();
    if (!(await receivedCheckbox.isChecked())) {
      await receivedCheckbox.check();
    }
    const paidInput = page.locator('input[inputmode="decimal"]').last();
    await paidInput.fill("50");

    const [saleRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/transactions") && r.request().method() === "POST"),
      page.getByRole("button", { name: /^Save$/i }).last().click(),
    ]);
    expect(saleRes.ok()).toBeTruthy();
    const saleBody = await saleRes.json();
    const saleTxn = saleBody.transaction || saleBody.data || saleBody;
    const saleId = saleTxn.id;
    expect(Number(saleTxn.total_amount ?? saleTxn.totalAmount ?? saleTxn.total ?? 0)).toBe(118);
    expect(Number(saleTxn.paid_amount ?? saleTxn.paidAmount ?? saleTxn.paid ?? 0)).toBe(50);
    expect(Number(saleTxn.balance_amount ?? saleTxn.balanceAmount ?? saleTxn.balance ?? 0)).toBe(68);

    // Verify item stock = 15 via API
    const itemsAfterSale = await page.request.get("/api/items?limit=all", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const itemsList2 = await itemsAfterSale.json();
    const arr2 = Array.isArray(itemsList2) ? itemsList2 : itemsList2.items || itemsList2.data || [];
    const createdItem2 = arr2.find((it) => it.name === itemName);
    expect(Number(createdItem2.current_stock ?? createdItem2.currentStock ?? createdItem2.stock ?? 0)).toBe(15);

    // 5. Verify Reports load with created transactions
    for (const r of ["/reports/sale", "/reports/purchase", "/reports/profit-and-loss", "/reports/cash-flow"]) {
      await page.goto(r, { waitUntil: "networkidle" });
      await expect(page).not.toHaveURL(/\/login/);
    }

    // 6. Delete test sale and verify stock reversal back to 20
    if (saleId) {
      const delRes = await page.request.delete(`/api/transactions/${encodeURIComponent(saleId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delRes.ok()).toBeTruthy();

      const itemsAfterDel = await page.request.get("/api/items?limit=all", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const itemsList3 = await itemsAfterDel.json();
      const arr3 = Array.isArray(itemsList3) ? itemsList3 : itemsList3.items || itemsList3.data || [];
      const createdItem3 = arr3.find((it) => it.name === itemName);
      expect(Number(createdItem3.current_stock ?? createdItem3.currentStock ?? createdItem3.stock ?? 0)).toBe(20);
    }

    // 7. Delete test purchase, verify stock reverses to 0, and repeat delete (no double reversal)
    if (purchaseId) {
      const delPur1 = await page.request.delete(`/api/transactions/${encodeURIComponent(purchaseId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delPur1.ok()).toBeTruthy();

      const delPur2 = await page.request.delete(`/api/transactions/${encodeURIComponent(purchaseId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delPur2.ok()).toBeTruthy();

      const itemsAfterPurDel = await page.request.get("/api/items?limit=all", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const itemsList4 = await itemsAfterPurDel.json();
      const arr4 = Array.isArray(itemsList4) ? itemsList4 : itemsList4.items || itemsList4.data || [];
      const createdItem4 = arr4.find((it) => it.name === itemName);
      expect(Number(createdItem4.current_stock ?? createdItem4.currentStock ?? createdItem4.stock ?? 0)).toBe(0);
    }
  });

  test("Direct multi-tenant isolation using Business B actual IDs (GET, PUT, DELETE)", async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    const bizBPartyId = process.env.E2E_BIZ_B_PARTY_ID;
    const bizBItemId = process.env.E2E_BIZ_B_ITEM_ID;
    const bizBTxnId = process.env.E2E_BIZ_B_TXN_ID;
    test.skip(!email || !password || !bizBPartyId || !bizBItemId || !bizBTxnId, "E2E Business B IDs required");

    await page.goto("/login");
    await page.locator('input[type="email"], input[name="email"]').fill(email);
    await page.locator('input[type="password"], input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|company-profile)/);

    const token = await page.evaluate(() => window.localStorage.getItem("usk_auth_token"));
    const headers = { Authorization: `Bearer ${token}` };

    for (const [base, id] of [
      ["/api/parties", bizBPartyId],
      ["/api/items", bizBItemId],
      ["/api/transactions", bizBTxnId],
    ]) {
      const getRes = await page.request.get(`${base}/${id}`, { headers });
      expect([403, 404]).toContain(getRes.status());

      const putRes = await page.request.put(`${base}/${id}`, { headers, data: { name: "Hacked" } });
      expect([400, 403, 404, 405]).toContain(putRes.status());

      const delRes = await page.request.delete(`${base}/${id}`, { headers });
      if (delRes.status() === 200) {
        const delBody = await delRes.json();
        expect(delBody.deletedIds || []).toEqual([]);
      } else {
        expect([403, 404]).toContain(delRes.status());
      }
    }
  });
});
