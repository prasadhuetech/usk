# USK — Security and Reliability Audit

- **P0 Cross-Tenant Upserts**: Fixed across all `10` core & secondary routers (`parties`, `items`, `transactions`, `bank_accounts`, `inventory_adjustments`, `expense_categories`, `expense_items`, `units`, `cash_bank`, `pos`) — **VERIFIED END TO END / API** (`404` on Business B IDs).
- **P1 Unauthenticated `/login` 401 Burst**: Fixed in `main.jsx` and `databaseRepository.js` (`33 → 0` 401s) — **VERIFIED END TO END**.
- **P1 Production CORS**: Hardened in `backend/src/config/cors.js` (`3/3` PASS) — requires `CLIENT_ORIGIN` in `NODE_ENV=production`, excludes dev defaults, rejects `*`.
- **P1 Concurrent Linked Returns**: Fixed with `FOR UPDATE` parent lock + `ER_LOCK_DEADLOCK` → `409 Conflict` — **VERIFIED AT API LEVEL**.
- **JWT Enforcement**: Throws `FATAL: JWT_SECRET environment variable is required` if unset.
