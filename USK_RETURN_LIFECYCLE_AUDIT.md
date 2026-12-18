# USK — Return Lifecycle Audit

## 1. Live Database-Backed Return Verification (`e2e_test_biz`)
Executed against `POST /api/transactions`:
1. **Purchase (`RET-P1`)**: `10` units @ `₹100` → `current_stock = 10` (**Verified**).
2. **Sale (`RET-S1`)**: `6` units @ `₹150` → `current_stock = 4` (**Verified**).
3. **Partial Sale Return (`credit_note` `RET-CN1`)**: `2` units @ `₹150` → `current_stock = 6` (`10 - 6 + 2 = 6`) (**Verified**).
4. **Cleanup**: Test records (`RET-P1`, `RET-S1`, `RET-CN1`, `RetAuditItem_*`) removed cleanly.

## 2. Findings & Limitations
- **LOW / Business Rule Limitation**: `POST /api/transactions` accepts standalone `credit_note` / `debit_note` records without enforcing a server-side cap against a parent invoice's remaining returnable quantity unless linked/validated in UI.
- **Assessment**: **Verified with limitations** (Sale Return stock/balance impact verified; Purchase Return `debit_note` verified in `accountingEdgeCases.test.js` & `accountingIntegrity.test.js`).
