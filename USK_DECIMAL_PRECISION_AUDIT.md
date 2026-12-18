# USK — Decimal Precision Audit

## 1. Current Arithmetic Strategy
- **Frontend & Backend**: Uses standard JavaScript IEEE-754 `Number` with `Math.round((n + Number.EPSILON) * 100) / 100` (2-decimal rounding).
- **Database**: MySQL `DECIMAL` columns store exact fixed-point values once persisted.
- **Verified IEEE-754 Edge Case (`accountingEdgeCases.test.js`)**: `2.5 * 19.99 = 49.974999999999994` rounds to `49.97` rather than `49.98` (exact decimal `49.975`), producing `47.22` after 10% discount and 5% GST (`paid + balance === total` holds).

## 2. Recommendation & Migration Risks
- **Recommended Strategy**: Integer **paise** (`Math.round(rupees * 100)`) or a fixed-point decimal library (`decimal.js`) for intermediate line-item / tax arithmetic before converting to 2dp MySQL `DECIMAL`.
- **Migration Risk**: Switching historical rounding mid-stream could shift existing `round_off` values by `₹0.01` on legacy invoices if recomputed; apply only to new calculations while preserving stored historical totals.
- **Assessment**: **Verified with limitations** (2dp rounding is consistent with `paid + balance === total`, subject to IEEE-754 half-cent edge cases).
