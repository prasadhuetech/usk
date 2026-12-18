# USK — Decimal Remediation Report

**Issue Status**: **FIXED / VERIFIED**

## 1. Implementation (`BigInt` Scaled Fixed-Point Arithmetic)
- **Created**:
  - `backend/src/utils/moneyDecimal.js` (`round2Exact`, `addMoney`, `subMoney`, `mulMoney`, `calcGstLineExact`)
  - `frontend/src/utils/moneyDecimal.js` (re-exports shared helpers)
- **Rounding Policy**: Exact `BigInt` scaled arithmetic throughout intermediate multiplications/additions, rounded Half-Up (`r >= half`) at 2 decimal places (paise). Historical invoice totals in MySQL are untouched.

## 2. Verification (`backend/src/tests/accountingEdgeCases.test.js`)
- `addMoney(0.1, 0.2) === 0.3` (**PASS**)
- `mulMoney(19.99, 2.5) === 49.98` (**PASS** — eliminates IEEE-754 `49.974999999999994`)
- `round2Exact("10.005") === 10.01` (**PASS**)
- `calcGstLineExact({ qty: 2.5, rate: 19.99, discountPct: 10, taxRate: 5 })` → `gross: 49.98`, `discount: 5`, `taxable: 44.98`, `gst: 2.25`, `total: 47.23`, `paid (20) + balance (27.23) === 47.23` (**PASS**)
