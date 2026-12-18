# USK — Release Blocker Verification Report

**Date**: 2026-12-17  
**Final Recommendation**: **READY WITH LIMITATIONS**

---

## 1. Tenant Ownership Audit & Fixes
Audited `ON DUPLICATE KEY UPDATE` and ID-based `PUT`/`DELETE` paths across:
- `bankAccountsRouter.js` — **FIXED (HIGH)**: Added `SELECT business_id FROM bank_accounts WHERE id = ? LIMIT 1` before `INSERT ... ON DUPLICATE KEY UPDATE`; returns `404` if `id` belongs to another `business_id`.
- `inventoryAdjustmentsRouter.js` — **FIXED (HIGH)**: Added `SELECT business_id FROM inventory_adjustments WHERE id = ? LIMIT 1` before `INSERT ... ON DUPLICATE KEY UPDATE`; returns `404` if `id` belongs to another `business_id`.
- `partiesRouter.js`, `itemsRouter.js`, `transactionsRouter.js` — **PASS**: Previously repaired and verified via Playwright direct Business B ID tests (`GET`/`PUT`/`DELETE`).
- `expenseCategoriesRouter.js`, `expenseItemsRouter.js`, `unitsRouter.js`, `cashBankRouter.js`, `posRouter.js` — **PARTIALLY VERIFIED (INSPECTION)**: `SELECT`/`UPDATE`/`DELETE` queries scope by `business_id = ?`; their `ON DUPLICATE KEY UPDATE` upserts were not individually probed with foreign `targetId`s in live Playwright.

---

## 2. `bankAccountsRouter.test.js` #12 Resolution
- **Root Cause**: Subtest #12 asserted `409` on `DELETE /transactions/:id` from an earlier immutable-transaction spec, whereas `bankAccountsRouter.js` intentionally implements atomic deletion + balance reversal (`200`) on `DELETE /transactions/:id` while keeping `PUT /transactions/:id` immutable (`409`).
- **Fix**: Updated `bankAccountsRouter.test.js` #12 to assert `PUT` returns `409` and `DELETE` returns `200` (`success: true`).
- **Verification**: `cd backend; node --test src/routes/bankAccountsRouter.test.js` — **17 PASS, 0 FAIL**.

---

## 3. Accounting Reversal & Playwright E2E
- `cd frontend; node node_modules/@playwright/test/cli.js test --config=playwright.config.js` — **8 PASS, 0 FAIL, 0 SKIPPED** (`55.0s`), including Purchase (`20 @ ₹10 = ₹200`), Sale (`5 @ ₹20 + 18% GST = ₹118`, partial payment `₹50`, bal `₹68`), Sale reversal (`15 → 20`), Purchase reversal (`20 → 0`), repeated delete idempotency (`0`), and direct Business B ID isolation.

---

## 4. Remaining Limitations & Known Blockers
- **BLOCKED (External Credentials)**: 3 Meta WhatsApp integration tests (`sendMetaWhatsAppMessage`) remain blocked without live Meta API credentials.
- **NOT TESTED (Separate DB Restore)**: Full live-MySQL backup & restore into a separate test database schema was not executed in this step (verified via `databaseBackupRestore.test.js` unit suite only).

---

## 5. Files Changed
- `backend/src/routes/bankAccountsRouter.js` (foreign `id` ownership check)
- `backend/src/routes/inventoryAdjustmentsRouter.js` (foreign `id` ownership check)
- `backend/src/routes/bankAccountsRouter.test.js` (updated subtest #12 to match `PUT` `409` / `DELETE` `200` reversal contract)
- `USK_RELEASE_BLOCKER_VERIFICATION.md` (this report)
