# USK — Phase 3 Regression Report

## 1. Executed Test Suites (Post-Remediation)
| Suite | Passed | Failed | Skipped | Command / Notes |
|---|---|---|---|---|
| Backend Accounting & CORS (`7` suites) | **45** | 0 | 0 | `accountingEdgeCases.test.js` (`4`), `accountingIntegrity.test.js` (`7`), `paymentAccountingAndRouting.test.js` (`5`), `cashReconciliationAndRestore.test.js` (`4`), `orderPersistenceAndRouting.test.js` (`5`), `bankAccountsRouter.test.js` (`17`), `cors.test.js` (`3`) |
| Playwright E2E (`3` specs) | **8** | 0 | 0 | `usk-e2e.spec.js` (`4`), `usk-business-workflow.spec.js` (`2`), `usk-real-operations.spec.js` (`2`) (`1.2m`) |
| Frontend Production Build | **PASS** | 0 | 0 | `npm run build` (`692` modules, `5.65s`) |
| Live Concurrent Return Test | **PASS** | 0 | 0 | `CONC-CN2` (`200`) + `CONC-CN3` (`409`), `TOTAL_RETURNED_QTY: 9 <= 10` |

## 2. Files Changed in Phase 3
- `backend/src/utils/moneyDecimal.js` (new — `BigInt` scaled exact decimal helpers)
- `frontend/src/utils/moneyDecimal.js` (new — shared export)
- `backend/src/routes/transactionsRouter.js` (linked return `FOR UPDATE` parent lock + remaining quantity validation + `ER_LOCK_DEADLOCK` → `409 Conflict`)
- `backend/src/tests/accountingEdgeCases.test.js` (exact decimal & GST tests)
