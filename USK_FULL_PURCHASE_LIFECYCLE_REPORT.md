# USK — Full Purchase Lifecycle Report

| Step / Feature | Classification | Evidence |
|---|---|---|
| Purchase Order (`P4-PO1`) zero stock impact | **VERIFIED AT API LEVEL** | `stockAfterPO: 0` on `e2e_test_biz`; `orderPersistenceAndRouting.test.js` (`5/5`) |
| Purchase Bill (`20 @ ₹10 = ₹200` via UI, `10 @ ₹100` via API) | **VERIFIED END TO END** | `usk-real-operations.spec.js` (`22.2s` PASS); `stockAfterPur: 10` |
| Linked Debit Note / Purchase Return (`P4-DN1`, `qty = 2`) | **VERIFIED AT API LEVEL** | `stockAfterCN: 7` → `stockAfterDN: 5` |
| Purchase Deletion Reversal & Repeated Delete Idempotency | **VERIFIED END TO END** | `usk-real-operations.spec.js`: stock `20 → 0` and stays `0` on repeat `DELETE` |
