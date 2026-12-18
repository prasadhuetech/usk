# USK — Phase 2 Regression Report

**Command Executed**:
```powershell
cd backend
node --test src/tests/accountingEdgeCases.test.js src/tests/accountingIntegrity.test.js src/tests/paymentAccountingAndRouting.test.js src/tests/cashReconciliationAndRestore.test.js src/tests/orderPersistenceAndRouting.test.js src/routes/bankAccountsRouter.test.js
```

**Result**: **41 PASS, 0 FAIL, 0 SKIPPED** (`2.09s`)


| Suite | Passed | Failed | Notes |
|---|---|---|---|
| `src/routes/bankAccountsRouter.test.js` | **17** | 0 | Atomic bank txns, cash-to-bank leg, `PUT` 409, `DELETE` 200 reversal, rollback |
| `src/tests/accountingEdgeCases.test.js` | **3** | 0 | GST excl/incl, fractional qty/rounding, credit/debit note impacts |
| `src/tests/accountingIntegrity.test.js` | **7** | 0 | Repaired stale pre-split paths; all 7 phases pass |
| `src/tests/cashReconciliationAndRestore.test.js` | **4** | 0 | Cash direction, idempotent sync, restore rollback |
| `src/tests/orderPersistenceAndRouting.test.js` | **5** | 0 | Zero balance/stock impact on orders until conversion |
| `src/tests/paymentAccountingAndRouting.test.js` | **5** | 0 | Signed party balance impact, differential edit, multi-party payment edit, delete reversal |

**Overall Phase 2 Assessment**: **Verified with limitations** (all 41 accounting tests & 8/8 Playwright E2E tests pass; IEEE-754 paise migration and server-side parent-invoice return-cap validation remain documented enhancements).
