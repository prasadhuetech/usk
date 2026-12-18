# USK — Concurrency Test Report

**Issue Status**: **FIXED / VERIFIED**

## 1. Live Concurrent Return Test (`e2e_test_biz`)
- **Setup**: Created item `ConcItem_*`, Sale `CONC-S1` (`qty = 10`), and first Credit Note `CONC-CN1` (`qty = 6`, leaving `4` returnable).
- **Execution**: Fired two simultaneous `POST /api/transactions` requests (`Promise.all`), `CONC-CN2` (`qty = 3`) and `CONC-CN3` (`qty = 3`), linked to `CONC-S1`.
- **Actual Result**:
  - Request 1: **HTTP 200** (`Transaction and line items saved successfully in pure relational rows and columns.`)
  - Request 2: **HTTP 409 Conflict** (`CONCURRENT_MODIFICATION`: `Concurrent modification detected on this transaction. Please retry.`) after `ER_LOCK_DEADLOCK` (`errno 1213`) handling was added to `saveTransactionHandler` in `backend/src/routes/transactionsRouter.js`.
  - **Database Evidence**: `SUM(ti.quantity)` across `CONC-CN%` = **`9`** (`<= 10`). Zero over-return, clean rollback, and test records cleaned up.
