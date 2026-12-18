# USK — Full Sales Lifecycle Report

| Step / Feature | Classification | Evidence |
|---|---|---|
| Estimate (`P4-EST1`) & Sale Order (`P4-SO1`) zero stock impact | **VERIFIED AT API LEVEL** | `stockAfterEstSO: 0` on `e2e_test_biz` |
| Sale Invoice (`5 @ ₹20 + 18% GST = ₹118`, partial payment `₹50`, balance `₹68`) | **VERIFIED END TO END** | `usk-real-operations.spec.js` (`22.2s` PASS) |
| Linked Credit Note (`P4-CN1`, `qty = 2`) & stock restoration | **VERIFIED AT API LEVEL** | `stockAfterSale: 5` → `stockAfterCN: 7` |
| Concurrent Linked Return Validation (`FOR UPDATE`) | **VERIFIED AT API LEVEL** | `CONC-CN2` (`200`) + `CONC-CN3` (`409`), `TOTAL_RETURNED_QTY: 9 <= 10` |
| Sale Deletion Reversal & Idempotency | **VERIFIED END TO END** | `usk-real-operations.spec.js`: stock `15 → 20` |
| Estimate → Sale Order → Invoice UI conversion | **PARTIALLY VERIFIED** | Verified at API/order-unit level (`orderPersistenceAndRouting.test.js` `5/5`); UI multi-step conversion not run in Playwright |
