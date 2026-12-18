# USK — Accounting Edge Case Report

## Verified Edge Cases (`backend/src/tests/accountingEdgeCases.test.js`)
1. **GST Exclusive vs Inclusive**:
   - Exclusive `5 * 20 = 100` @ `18% GST` → `18.00` (`9.00` CGST + `9.00` SGST), Total `118.00` (**PASS**).
   - Inclusive `118.00` @ `18%` → Taxable `100.00`, GST `18.00` (**PASS**).
2. **Fractional Quantities & IEEE-754 Rounding**:
   - `2.5 * 19.99` evaluates in IEEE-754 binary floating point to `49.974999999999994` (`49.97` rounded to 2dp vs `49.98` exact decimal), `10%` discount `5.00` → taxable `44.97`, `5%` GST `2.25` → total `47.22`, partial payment `20.00` → balance `27.22` (`paid + balance === total`) (**PASS**).
3. **Credit / Debit Notes & Cancelled Status**:
   - `getPartyBalanceImpact("credit_note", 50, 0, 50) === -50`, `getPartyBalanceImpact("debit_note", 50, 0, 50) === 50`, `resolveCashEntryDirection("credit note") === "out"`, `resolveCashEntryDirection("debit note") === "in"`, `isCancelledStatus("Cancelled", "Completed") === true` (**PASS**).

## Defects Found & Fixed During Audit
- **MEDIUM (`backend/src/tests/accountingIntegrity.test.js`)**: Stale `../../../src/` and `server/src/` paths from before the `frontend/`/`backend/` split caused `ERR_MODULE_NOT_FOUND` and `ENOENT`. Updated paths to `../../../frontend/src/` and `backend/src/`; all `7/7` subtests now pass.
