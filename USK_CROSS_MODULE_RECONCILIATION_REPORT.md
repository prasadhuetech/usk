# USK — Cross-Module Reconciliation Report

| Reconciliation Area | Classification | Evidence |
|---|---|---|
| Sales → Inventory → Party Balance → Reports | **VERIFIED END TO END** | `usk-real-operations.spec.js` + `accountingIntegrity.test.js` (`7/7`) |
| Purchase → Inventory → Supplier Balance → Reports | **VERIFIED END TO END** | `usk-real-operations.spec.js` + `P4_RESULTS` |
| Bank Transactions ↔ Bank Accounts ↔ Cash-in-Hand | **VERIFIED AT UNIT LEVEL** | `bankAccountsRouter.test.js` (`17/17`) + `cashReconciliationAndRestore.test.js` (`4/4`) |
| Loan Repayments ↔ Loan Outstanding Balance | **VERIFIED AT API LEVEL** | `5000 - 1000 principal = 4000` in MySQL |
| Multi-Tenant Isolation Across `10` Core & Secondary Routers | **VERIFIED END TO END / API** | Business A `GET`/`PUT`/`DELETE`/upsert against Business B IDs rejected (`404`/`400`/`deletedIds: []`) |
| Separate-Schema MySQL Backup & Restore (`37/37` tables) | **VERIFIED AT DB LEVEL** | `vyapaar_restore_test` row-count parity (`0` mismatches) |
