# USK — Security & Reliability Report

## Key Security Controls Verified
1. **JWT Authentication & Secret Enforcement**: `backend/src/middleware/authMiddleware.js` throws `FATAL: JWT_SECRET environment variable is required` if unset. `POST /api/auth/logout` revokes tokens in `revoked_tokens`.
2. **Cross-Tenant IDOR / Upsert Protection**:
   - Repaired `INSERT ... ON DUPLICATE KEY UPDATE` paths across `partiesRouter.js`, `itemsRouter.js`, `transactionsRouter.js`, `bankAccountsRouter.js`, `inventoryAdjustmentsRouter.js`, `expenseCategoriesRouter.js`, `expenseItemsRouter.js`, `unitsRouter.js`, `cashBankRouter.js`, and `posRouter.js` with explicit `SELECT business_id FROM <table> WHERE id = ? LIMIT 1` checks returning `404` on mismatch.
   - Verified via Playwright (`GET`, `PUT`, `DELETE` against Business B IDs) and live Business B upsert tests (`ALL_7_CROSS_TENANT_UPSERTS_REJECTED_404`).
3. **Production CORS**: `backend/src/config/cors.js` (`3/3` PASS) enforces `CLIENT_ORIGIN` in `NODE_ENV=production`, excludes `localhost`/`devtunnels.ms` defaults, and rejects `*`.
4. **Unauthenticated Boot Sync**: Fixed `frontend/src/main.jsx` and `frontend/src/services/databaseRepository.js` so `/login` emits `0` `401 Unauthorized` requests (down from 33).
