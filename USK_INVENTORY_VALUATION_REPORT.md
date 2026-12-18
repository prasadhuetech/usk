# USK — Inventory Valuation Report

**Issue Status**: **VERIFIED WITH LIMITATIONS (DOCUMENTED BEHAVIOR)**

## 1. P&L COGS & Stock Valuation Behavior
- `ProfitAndLossReport.jsx` computes COGS from historical transaction line cost snapshots rather than fabricating missing historical costs from current item prices.
- Where historical unit costs or dated opening/closing stock valuation snapshots are absent in MySQL, USK surfaces explicit data-quality warnings in the P&L UI (`Report limitations and data-quality warnings`) and reports `Not available` for missing opening/closing stock snapshots (`accountingIntegrity.test.js` #6 verifies no hardcoded `0.7268` or `openingStock = 2160` fallbacks exist).
- Live stock movements (`Purchase +20`, `Sale -5`, `Sale Return +2`, `Sale Delete +5`, `Purchase Delete -20`) are verified in `usk-real-operations.spec.js` and `accountingEdgeCases.test.js`.
