# USK — Financial Reconciliation Report

## 1. End-to-End Reconciliation (Playwright + MySQL)
- **Purchase (`20 @ ₹10`)**: `total_amount = 200`, `inventory_items.current_stock` `0 → 20` (**PASS**).
- **Sale (`5 @ ₹20 + 18% GST`, partial payment `₹50`)**: `total_amount = 118`, `paid_amount = 50`, `balance_amount = 68`, `inventory_items.current_stock` `20 → 15` (**PASS**).
- **Sale Deletion Reversal**: `current_stock` `15 → 20` (**PASS**).
- **Purchase Deletion Reversal + Repeated Delete Idempotency**: `current_stock` `20 → 0` and stays `0` on repeated `DELETE` (**PASS**).

## 2. Module & Report Parity Checks
- **Party Balances (`calculatePartyBalances` in `accountingIntegrity.test.js`)**: Opening `100` + Sale outstanding `400` = `500` receivable; cancelled sale excluded; out-of-range payment excluded; unlinked in-range payment `25` in payable (**PASS**).
- **Bank Accounts (`bankAccountsRouter.test.js`)**: `17/17` pass — atomic `money-in`/`money-out`, cash-to-bank transfer cash leg, `PUT` `409`, `DELETE` `200` balance reversal, and DB error rollback (**PASS**).
- **Orders (`orderPersistenceAndRouting.test.js`)**: `5/5` pass — orders carry `0` party balance impact and `0` stock delta until converted (**PASS**).
- **Cash Restoration (`cashReconciliationAndRestore.test.js`)**: `4/4` pass — idempotent cash sync and rollback on failure (**PASS**).
