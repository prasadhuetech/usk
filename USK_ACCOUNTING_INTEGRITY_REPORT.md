# USK — Accounting & Financial Integrity Report

## Verified Accounting Flows (Playwright E2E + MySQL)
1. **Purchase Workflow**: Created `20` units @ `₹10` = `₹200` via `/purchase-expense/purchase-bills/new`; verified `total_amount = 200` and `current_stock = 20`.
2. **Sales + GST + Partial Payment Workflow**: Created `5` units @ `₹20` + `18% GST` = `₹118` (`₹100` taxable + `₹18` GST) with `₹50` partial payment via `/sales/sale-invoices/new`; verified `total_amount = 118`, `paid_amount = 50`, `balance_amount = 68`, and `current_stock = 15`.
3. **Atomic Reversals & Idempotency**:
   - Deleted test sale → `current_stock` reversed `15 → 20`.
   - Deleted test purchase → `current_stock` reversed `20 → 0`.
   - Repeated purchase `DELETE` → `current_stock` remained `0` (no double reversal).
4. **Bank Transactions**: `bankAccountsRouter.test.js` (`17/17` PASS) verifies atomic `money-in`/`money-out` balance updates, cash-to-bank transfers, `PUT` 409 immutability, and `DELETE` 200 atomic reversal.
5. **GST Reports**: Previously verified `18/18` PASS in GST unit/integration tests.
