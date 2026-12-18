# USK — Release Candidate Checklist

**Release Candidate Status**: **READY WITH LIMITATIONS**

## Pre-Release Verification Gate

| Check | Status | Notes |
|---|---|---|
| `JWT_SECRET` required at startup | **PASS** | Enforced in `backend/src/middleware/authMiddleware.js` |
| Production CORS Origin Hardening | **PASS** | Enforced in `backend/src/config/cors.js` (`3/3` tests in `cors.test.js` pass; dev defaults excluded in prod; `*` rejected) |
| Cross-tenant ID ownership (`parties`, `items`, `transactions`, `bank_accounts`, `inventory_adjustments`, `expense_categories`, `expense_items`, `units`, `cash_bank`, `pos`) | **PASS** | Verified via Playwright + live Business B ID upsert checks (`404`) |
| Playwright E2E Suite (`8` tests) | **PASS** | Auth, navigation, Purchase/Sale/GST/Partial Payment, Sale & Purchase reversals, direct Business B IDs |
| Bank Accounts Route Suite (`17` tests) | **PASS** | `node --test src/routes/bankAccountsRouter.test.js` |
| Backup/Restore Unit Suite (`7` tests) | **PASS** | `node --test src/services/databaseBackupRestore.test.js` |
| Separate-Schema MySQL Restore (`37` tables) | **PASS** | Verified row-count parity (`parties: 188`, `inventory_items: 124`, `transactions: 215`) |
| Frontend Production Build (`npm ci` + `npm run build`) | **PASS** | 692 modules |
| Meta WhatsApp Integration (`3` tests) | **BLOCKED** | Requires live Meta WhatsApp API credentials |
