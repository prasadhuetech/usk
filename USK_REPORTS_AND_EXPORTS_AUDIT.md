# USK — Reports and Exports Audit

- **Sales, Purchase, P&L, Cash Flow UI Navigation**: **VERIFIED END TO END** in Playwright (`usk-business-workflow.spec.js` & `usk-real-operations.spec.js`, `0` HTTP 500 errors).
- **GST Reports**: Previously verified **18/18 PASS** in GST unit/integration tests.
- **Party Balances (`calculatePartyBalances`)**: **VERIFIED AT UNIT LEVEL** (`accountingIntegrity.test.js` #4, excludes `Cancelled` invoices and respects date ranges).
- **P&L Costing Limitation**: Explicitly warns when historical unit costs or dated stock valuation snapshots are absent rather than fabricating values.
- **PDF/XLSX File Download Content**: **NOT VERIFIED** in automated Playwright file-download parsing (`docs` chunk `822.75 kB` builds cleanly).
