# USK — Complete Developer Knowledge Transfer & Architecture Handbook

> **Purpose**: Comprehensive, source-verified technical handbook for maintaining, debugging, extending, and explaining the USK Business Accounting, Billing, Inventory, and GST Management System.  
> **Strict Accuracy Note**: Every file path, function, route, and table below is verified directly against the repository. Unverified or externally blocked areas (e.g. Meta WhatsApp live API sends without credentials) are explicitly marked. All secrets/credentials are redacted.

---

## PART 1 — PROJECT OVERVIEW

### What USK Does & Business Problems Solved
USK is a multi-tenant **Business Accounting, Billing, Inventory, and GST Management System** built for Indian SMBs/retailers/traders. It solves:
1. **Invoicing & Billing**: GST-compliant Sales Invoices, POS billing, Estimates/Quotations, Proforma Invoices, Sale/Purchase Orders, Delivery Challans, and Credit/Debit Notes (Returns).
2. **Inventory & Batch Control**: Product/Service tracking, multi-unit conversions, batch/expiry tracking, barcode generation, and stock adjustments.
3. **Receivables, Payables & Cash/Bank**: Party ledgers, partial/full payments (`Payment In` / `Payment Out`), Cash-in-Hand, multiple Bank Accounts, Cheques, and Loan Accounts with principal/interest repayments.
4. **Compliance & Financial Reporting**: 25+ reports including GSTR-3B, GST Rate/Summary, Profit & Loss (Accounting & USK views), Balance Sheet, Cash Flow, Stock Summary, and Party Statements, plus PDF/XLSX exports and `.usv`/MySQL backup & restore.

### Technology Stack
| Layer | Technologies | Why Used |
|---|---|---|
| **Frontend** | React `19.2.7`, React Router `7.18.1`, Vite `8.1.1`, Tailwind CSS `4.3.3` | Component UI, `React.lazy` route code-splitting, fast HMR/build |
| **Exports & Docs** | `jspdf` `4.2.1`, `xlsx` `0.18.5`, `html2canvas` `1.4.1`, `fflate` | Client-side vector PDFs, Excel workbooks, and compressed `.usv` backups |
| **Backend** | Node.js (ESM), Express `5.2.1`, `cors` `2.8.6`, `multer` `2.4.0` | REST API, middleware pipeline, multipart file uploads |
| **Auth & Security** | `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3` / `bcrypt` `6.0.0` | Stateless JWT auth with DB-backed revocation (`revoked_tokens`) & hashed passwords |
| **Database** | MySQL (`mysql2` `3.24.4` Promise pool) | ACID transactions (`beginTransaction`/`commit`/`rollback`) and `FOR UPDATE` row locks across 37 normalized relational tables |
| **External** | `nodemailer`, `cloudinary`, `googleapis`, Meta/WhatsApp APIs | Email OTP/password reset, image/asset hosting, Google Drive backup, WhatsApp notifications |
| **Testing** | `node:test` (`node:assert/strict`), `@playwright/test` `1.66.0` | Unit/API tests and real Chromium E2E workflows |

### High-Level Architecture Diagram
```mermaid
flowchart LR
  User["Browser (React 19 + Vite SPA)"] -->|"/api/* (Bearer JWT + X-Business-Id)"| ViteProxy["Vite Dev Proxy / Reverse Proxy"]
  ViteProxy --> Express["Express 5 API (backend/src/index.js)"]
  Express --> MW["CORS -> json(35mb) -> optionalAuth -> requireAuth"]
  MW --> Routers["29 Mounted Route Modules (parties, items, transactions, cashBank, bankAccounts, reports, auth...)"]
  Routers -->|"mysql2 pool + beginTransaction + FOR UPDATE"| MySQL[("MySQL: vyapaar (37 Normalized Tables)")]
  Routers -->|"Optional External"| Ext["Nodemailer / Cloudinary / Google Drive / Meta WhatsApp"]
```

---

## PART 2 — COMPLETE FOLDER STRUCTURE

### Frontend (`frontend/`)
- `frontend/package.json`: Scripts `dev` (`vite`), `build` (`vite build` — note `vite` is a `devDependency`, so `npm ci` is required before `npm run build`), `lint`, `preview`.
- `frontend/vite.config.js`: React + Tailwind v4 plugins, `manualChunks` (`react`, `docs`, `canvas`), and `/api` proxy targeting `env.API_PROXY_TARGET || "http://127.0.0.1:5000"`.
- `frontend/playwright.config.js`: Loads git-ignored `.env.e2e`, sets `testDir: path.resolve(__dirname, "e2e")`, `timeout: 60000`, `workers: 1`, `baseURL: process.env.PLAYWRIGHT_BASE_URL || "https://ml0q45mm-5173.inc1.devtunnels.ms/"`.
- `frontend/src/main.jsx`: Entry point; gates `syncAllFromDatabase()` and `checkAndRunAutoBackup()` behind `usk_auth_token`, applies zoom, renders `<StrictMode><ThemeProvider><App /></ThemeProvider></StrictMode>`.
- `frontend/src/App.jsx`: `BrowserRouter`, `AppPasscodeProvider`, `ToastContainer`, `AuthGuard`, `AppPasscodeGuard`, `FeatureRouteGuard`, and 65+ lazy-loaded routes.
- `frontend/src/services/`:
  - `apiClient.js`: Shared `apiRequest()` fetch wrapper (`Authorization: Bearer <token>`, `X-Business-Id`, `credentials: "include"`).
  - `databaseRepository.js`: Live MySQL hydration (`syncAllFromDatabase`), in-memory cache stores, and `window.focus` re-sync (gated on `usk_auth_token`).
  - `authService.js`, `partyBalances.js`, `backupRestoreRepository.js`, `appSettingsStorage.js`.
- `frontend/src/pages/`: Grouped by domain (`Auth/`, `Dashboard/`, `Parties/`, `Items/`, `Sales/`, `Purchase/`, `CashBank/`, `Reports/`, `Utilities/`, `SyncShareBackup/`, `Settings/`, `CompanyProfile/`, `Legal/`).
- `frontend/src/utils/`: `moneyDecimal.js` (re-exports backend `BigInt` decimal helpers), `balanceSheetCalculations.js`, `expenseCalculations.js`, `dateUtils.js`, `gstinUtils.js`.

### Backend (`backend/`)
- `backend/package.json`: Scripts `dev` (`nodemon src/index.js`), `start` (`node src/index.js`), `db:views`, `import:hsn`, `db:maintenance`, etc.
- `backend/src/index.js`: Express bootstrap, `resolveClientOrigins()`, `cors()`, `express.json({ limit: "35mb" })`, `optionalAuth`, 29 `app.use("/api/...", ...)` mounts, error middleware, and `server.listen(PORT)` (`BACKEND_PORT || PORT || 5000`) which initializes MySQL schema (`initializeDatabaseSchema()`), seeds HSN codes, and starts rate-limit cleanup.
- `backend/src/config/`: `cors.js` (production CORS enforcement) and Google OAuth config.
- `backend/src/db/`: `mysql.js` (`mysql2/promise` pool from `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_CONNECTION_LIMIT`) and `initSchema.js`.
- `backend/src/middleware/`: `authMiddleware.js` (`JWT_SECRET` fatal check, `requireAuth`, `optionalAuth`, `businessIdFromRequest`).
- `backend/src/routes/`: Domain routers (`authRouter.js`, `partiesRouter.js`, `itemsRouter.js`, `transactionsRouter.js`, `bankAccountsRouter.js`, `cashBankRouter.js`, `posRouter.js`, `inventoryAdjustmentsRouter.js`, `expenseCategoriesRouter.js`, `expenseItemsRouter.js`, `unitsRouter.js`, `reportsRouter.js`, `balanceSheetRouter.js`, `backupRouter.js`, `settingsRouter.js`, etc.).
- `backend/src/utils/`: `moneyDecimal.js`, `partyAccounting.js`, `cashTransactionTypes.js`, `dateUtils.js`.

---

## PART 3 — FRONTEND ARCHITECTURE

- **Initialization (`frontend/src/main.jsx`)**: Checks `window.localStorage.getItem("usk_auth_token")` before calling `syncAllFromDatabase()` so `/login` does not fire unauthenticated `401` bursts.
- **Routing & Guards (`App.jsx`, `AuthGuard.jsx`)**: Public routes (`/login`, `/register`, legal pages) sit outside `AuthGuard`. Protected routes sit under `<AuthGuard><AppPasscodeGuard><MainLayout /></AppPasscodeGuard></AuthGuard>`. `AuthGuard` listens to `AUTH_CHANGED_EVENT` and `storage` events, redirecting unauthenticated users to `/login`.
- **API Communication (`apiClient.js`)**: `apiRequest(path, options)` prefixes `/api`, attaches `Authorization: Bearer <usk_auth_token>` and `X-Business-Id`, parses JSON/Blob, and throws normalized `Error` objects with `error.status` and `error.payload`.
- **State & Caching**: `ThemeContext` handles theme; `databaseRepository.js` hydrates collections from MySQL into in-memory stores and dispatches custom window events (`notifyBusinessDataChanged()`).
- **Exports**: `xlsx` (`XLSX.writeFile`) for 25+ spreadsheets (`Reports/*`, `ExportItems`, `PurchaseReturns`, `SaleReturns`, `DeliveryChallans`, `ImportParties` template) and `jspdf` (`jsPDF`) for vector PDFs (`SalePreview.jsx`, `PartyDetails.jsx`, `ExportItems.jsx`, `ReportPrintPreviewModal.jsx`).

### 5 Traced User Journeys
1. **Login**: `AuthPage.jsx` submits email/password → `POST /api/auth/login` → `authRouter.js` verifies `bcryptjs` hash & `email` → issues JWT → frontend stores `usk_auth_token` & triggers `AUTH_CHANGED_EVENT` → `AuthGuard` allows `/dashboard`.
2. **Create Party**: `PartyDetails.jsx` → `AddPartyModal.jsx` validates `form.partyName.trim()` → `POST /api/parties` → `partiesRouter.js` `savePartyHandler` checks duplicate name & cross-tenant `targetId` ownership → `INSERT INTO parties ... ON DUPLICATE KEY UPDATE`.
3. **Create Purchase**: `AddPurchase.jsx` → `POST /api/transactions` (`transactionType: "purchase"`) → `transactionsRouter.js` `saveTransactionHandler` starts MySQL transaction (`beginTransaction()`), locks item/party rows, inserts `transactions` + `transaction_items`, increments `inventory_items.current_stock`, updates `parties.current_balance`.
4. **Create Sale with Partial Payment**: `AddSale.jsx` computes GST & `receivedEnabled ? receivedAmount : 0` → `POST /api/transactions` → inserts `transactions` (`total_amount`, `paid_amount`, `balance_amount`), deducts stock (`FOR UPDATE`), increases customer receivable (`+balance_amount`), and inserts `cash_in_hand` / `bank_transactions` if paid.
5. **Download Invoice PDF**: `SalePreview.jsx` (supports `location.state.invoice` or `?id=` via `GET /api/transactions/:id`) → `handleDownloadPdf()` → builds vector `jsPDF` document (`pdf.save("Invoice_<number>.pdf")`).

---

## PART 4 — BACKEND ARCHITECTURE

- **Middleware Order (`backend/src/index.js`)**:
  1. `cors({ origin: CLIENT_ORIGINS, credentials: true })` (via `resolveClientOrigins()` in `backend/src/config/cors.js`)
  2. `express.json({ limit: "35mb" })`
  3. `optionalAuth` (decodes JWT if present)
  4. Route-level `requireAuth` (rejects unauthenticated or `revoked_tokens` requests with `401`)
  5. Global Express error handler `(error, req, res, _next)`
- **Layer Separation**:
  - **Routes (`src/routes/*.js`)**: Express route handlers containing HTTP parsing, input validation, and SQL transactions (`conn.beginTransaction()` / `commit()` / `rollback()`).
  - **Middleware (`src/middleware/authMiddleware.js`)**: JWT verification, `JWT_SECRET` enforcement, `businessIdFromRequest(req)` (always derived from verified JWT `req.user.businessId` when authenticated).
  - **Services (`src/services/*.js`)**: Shared business logic (`backupRestoreService.js`, `hsnService.js`, `rateLimiterService.js`, `dbMaintenanceService.js`).
  - **Utilities (`src/utils/*.js`)**: Pure helpers (`moneyDecimal.js`, `partyAccounting.js`, `cashTransactionTypes.js`, `dateUtils.js`).

---

## PART 5 — DATABASE ARCHITECTURE (`37` MySQL Tables)

### Tables
`app_settings`, `audit_trails`, `balance_sheet_accounts`, `bank_accounts`, `bank_transactions`, `business_files`, `businesses`, `cash_in_hand`, `cheques`, `company_profile_assets`, `company_profiles`, `email_verifications`, `expense_categories`, `expense_items`, `hsn_codes`, `inventory_adjustments`, `inventory_items`, `item_batches`, `loan_accounts`, `loan_repayments`, `login_attempts`, `migration_logs`, `parties`, `password_resets`, `pos_drafts`, `purchase_job_work_items`, `purchase_job_works`, `revoked_tokens`, `service_reminder_history`, `service_reminders`, `tally_import_batches`, `transaction_items`, `transaction_payments`, `transactions`, `unit_conversions`, `units`, `users`.

### Entity-Relationship Diagram
```mermaid
erDiagram
  businesses ||--o{ users : "has"
  businesses ||--o{ parties : "owns"
  businesses ||--o{ inventory_items : "owns"
  businesses ||--o{ transactions : "records"
  businesses ||--o{ bank_accounts : "owns"
  businesses ||--o{ loan_accounts : "owns"
  parties ||--o{ transactions : "party_id"
  transactions ||--o{ transaction_items : "transaction_id"
  transactions ||--o{ transaction_payments : "transaction_id"
  inventory_items ||--o{ transaction_items : "item_id"
  inventory_items ||--o{ item_batches : "item_id"
  bank_accounts ||--o{ bank_transactions : "account_id"
  loan_accounts ||--o{ loan_repayments : "loan_id"
```

### Multi-Tenancy & Concurrency Safety
- Every tenant-owned table stores `business_id` with composite indexes (`idx_txns_biz_type`, `idx_txns_party`, `idx_txns_date`, `uq_parties_biz_name`, `idx_items_biz`, `idx_bank_tx_biz`, etc.).
- Every `SELECT`, `UPDATE`, and `DELETE` filters by `WHERE business_id = ?`.
- Every `INSERT ... ON DUPLICATE KEY UPDATE` across all `10` core/secondary routers (`parties`, `items`, `transactions`, `bank_accounts`, `inventory_adjustments`, `expense_categories`, `expense_items`, `units`/`unit_conversions`, `cash_in_hand`, `cheques`, `loan_accounts`, `loan_repayments`, `pos_drafts`) verifies `SELECT business_id FROM <table> WHERE id = ? LIMIT 1` before upserting so a client-supplied foreign `id` returns `404` instead of colliding.
- Critical mutations use `conn.beginTransaction()` + `SELECT ... FOR UPDATE` row locks.

---

## PART 6 — COMPLETE BUSINESS WORKFLOWS (STATUS SUMMARY)

| Workflow | Status | Notes |
|---|---|---|
| 1. Registration & Login | **Implemented & Verified (E2E)** | Login/logout/session/redirect verified (`usk-e2e.spec.js`); OTP email registration depends on SMTP credentials |
| 2. Company Profile | **Implemented & Verified (API/Unit)** | `GET/POST /api/settings/company-profile` |
| 3. Parties (Customer/Supplier) | **Implemented & Verified (E2E)** | UI creation via `AddPartyModal.jsx` + `GET/PUT/DELETE /api/parties` |
| 4. Items / Products | **Implemented & Verified (E2E)** | UI creation via `AddItem` + `/api/items` |
| 5. Purchase Bill | **Implemented & Verified (E2E)** | `20 @ ₹10 = ₹200`, stock `+20`, deletion reversal verified |
| 6. Sales Invoice | **Implemented & Verified (E2E)** | `5 @ ₹20 + 18% GST = ₹118`, deletion reversal verified |
| 7. Partial & Full Payments | **Implemented & Verified (E2E)** | `₹50` received → `₹68` balance (`usk-real-operations.spec.js`) |
| 8. Inventory & Stock | **Implemented & Verified (E2E/API)** | Purchase, Sale, Return, Adjustment (`+5`), Reversals verified |
| 9. GST Calculation | **Implemented & Verified (E2E/Unit)** | 18% GST verified in UI + `18/18` GST tests + `accountingEdgeCases.test.js` |
| 10. Sale & Purchase Returns | **Implemented & Verified (API)** | Linked `FOR UPDATE` remaining-qty enforcement + concurrent `409` test |
| 11–12. Estimates & Orders | **Implemented & Verified (API/Unit)** | Zero stock/balance impact until converted (`P4_RESULTS` + `orderPersistenceAndRouting.test.js`) |
| 13–14. Cash, Bank & Loans | **Implemented & Verified (API/Unit)** | `bankAccountsRouter.test.js` (`17/17`), `cashReconciliationAndRestore.test.js` (`4/4`), `P4_RESULTS` loan `5000 → 4000` |
| 15. P&L & Balance Sheet | **Partially Verified** | UI loads cleanly; P&L warns when historical unit cost snapshots are missing |
| 16. PDF & Excel Exports | **Verified (15 parsed)** | Invoice PDF, Party Statement PDF, Items PDF, 12 XLSX exports parsed cleanly; 20 remaining report exports not individually parsed |
| 17. Backup & Restore | **Verified (DB/Unit)** | `databaseBackupRestore.test.js` (`7/7`) + separate-schema MySQL restore (`37/37` tables) |

---

## PART 7 — ACCOUNTING AND BUSINESS LOGIC

- **Party Balance Impact (`backend/src/utils/partyAccounting.js` → `getPartyBalanceImpact`)**:
  - `sale`: `+balanceAmount` (increases customer receivable).
  - `purchase`: `-balanceAmount` (increases supplier payable / negative balance).
  - `payment_in`: `-paidAmount`; `payment_out`: `+paidAmount`.
  - `credit_note`: `-balanceAmount`; `debit_note`: `+balanceAmount`.
  - Orders (`estimate`, `proforma`, `sale_order`, `purchase_order`): `0` impact until converted.
- **Exact Decimal Arithmetic (`backend/src/utils/moneyDecimal.js`)**:
  - Uses `BigInt` scaled integers (`mulMoney`, `addMoney`, `subMoney`, `calcGstLineExact`) with Half-Up rounding at 2dp (paise).
  - Numerical example: `calcGstLineExact({ qty: 2.5, rate: 19.99, discountPct: 10, taxRate: 5 })` → `gross = 49.98`, `discount = 5.00`, `taxable = 44.98`, `gst = 2.25`, `total = 47.23`.
- **Unresolved/Documented Limitation**: Existing `AddSale.jsx` UI still uses standard JS `Number` for legacy invoice calculations while `moneyDecimal.js` is wired and unit-tested (`accountingEdgeCases.test.js`) ready for gradual UI adoption without altering stored historical invoices.

---

## PART 8 — SECURITY ARCHITECTURE

- **JWT & Revocation (`backend/src/middleware/authMiddleware.js`)**: `JWT_SECRET` is mandatory at startup (`FATAL` error if missing). Logout inserts token hash into `revoked_tokens`.
- **Password Hashing (`backend/src/routes/authRouter.js`)**: Uses `bcryptjs` (`bcrypt.hash(..., 10)` / `bcrypt.compare`).
- **Tenant Isolation**: Authenticated `businessId` comes from the verified JWT via `businessIdFromRequest(req)` — forged `X-Business-Id` headers are ignored (`usk-business-workflow.spec.js`). Cross-tenant `targetId` upserts return `404`.
- **CORS (`backend/src/config/cors.js`)**: In `NODE_ENV=production`, `CLIENT_ORIGIN` is required, `localhost`/`devtunnels.ms` defaults are excluded, and wildcard `*` is always rejected.
- **Rate Limiting (`backend/src/services/rateLimiterService.js`)**: Tracks login attempts in `login_attempts`.
- **SQL Injection**: Parameterized `?` placeholders via `mysql2` pool across routes.

---

## PART 9 — ERROR HANDLING AND DEBUGGING

- **Backend → Frontend Error Flow**: Backend routes return `res.status(4xx|500).json({ success: false, message, code? })`. `apiRequest()` (`frontend/src/services/apiClient.js`) checks `if (!response.ok || payload?.success === false)` and throws an `Error` with `.status` and `.payload`. UI components catch it and show inline `setError(...)` (e.g. `AddPartyModal.jsx`) or `toast.error(...)`.
- **Database Rollbacks**: Multi-table endpoints (`transactionsRouter.js`, `bankAccountsRouter.js`, `inventoryAdjustmentsRouter.js`) wrap writes in `conn.beginTransaction()` → `conn.commit()` and execute `await conn.rollback()` in `catch`, releasing `conn` in `finally`. `ER_LOCK_DEADLOCK` (`errno 1213`) returns `409 Conflict` (`CONCURRENT_MODIFICATION`).
- **Debugging Examples**:
  - *401 on `/login`*: Check `frontend/src/main.jsx` and `databaseRepository.js` for unauthenticated API calls firing before `usk_auth_token` exists.
  - *Wrong Stock / Party Balance*: Query `transactions`, `transaction_items`, `inventory_items`, and `parties` for `business_id = ?`, then compare against `getPartyBalanceImpact()` in `backend/src/utils/partyAccounting.js`.
  - *PDF Download Fails*: Check `SalePreview.jsx` `handleDownloadPdf()` (`jsPDF` vector path) vs `PartyDetails.jsx` (`generatePartyStatementPdfBlob`).

---

## PART 10 — TESTING ARCHITECTURE

- **Unit & API Suites (`node:test`)**:
  - `backend/src/tests/accountingEdgeCases.test.js` (exact decimal, GST excl/incl, credit/debit note)
  - `backend/src/tests/accountingIntegrity.test.js` (tenant guards, date/FY, P&L no-fallback checks)
  - `backend/src/tests/paymentAccountingAndRouting.test.js` (signed party impact & differential edits)
  - `backend/src/tests/cashReconciliationAndRestore.test.js` (cash sync & rollback)
  - `backend/src/tests/orderPersistenceAndRouting.test.js` (zero order stock/balance impact)
  - `backend/src/routes/bankAccountsRouter.test.js` (`17/17` mock-pool HTTP suite)
  - `backend/src/routes/databaseEndpoints.test.js` (`11/11` live-MySQL schema & normalization suite)
  - `backend/src/config/cors.test.js` (`3/3` production CORS rules)
  - `frontend/src/services/databaseBackupRestore.test.js` (`7/7` sync & `.usv` backup checks)
- **Playwright E2E (`frontend/e2e/`)**:
  - `usk-e2e.spec.js`: `/login` 0-401s, `/dashboard` redirect, invalid token, login/reload/logout.
  - `usk-business-workflow.spec.js`: Module navigation (`0` 500s) + forged `x-business-id` isolation.
  - `usk-real-operations.spec.js`: UI Party/Item creation, Purchase (`20 @ ₹10`), Sale (`5 @ ₹20 + 18% GST`, `₹50` paid), Reports, Sale & Purchase reversals, repeated delete idempotency, direct Business B ID isolation.
- **Isolation & Cleanup**: Uses `e2e_test_biz` & `e2e_test_biz_b` with credentials in git-ignored `frontend/.env.e2e`.
- **Uncovered / Blocked**: 3 Meta WhatsApp integration tests remain blocked without live Meta API credentials.

---

## PART 11 — DEVELOPER OPERATIONS

Actual commands from `frontend/package.json` and `backend/package.json`:
- **Install dependencies**: `cd backend && npm ci` (or `npm install`) and `cd frontend && npm ci` (`vite` is a `devDependency`).
- **Start Backend**: `cd backend && npm run dev` (`nodemon src/index.js`) or `npm start` (`node src/index.js`).
- **Start Frontend**: `cd frontend && npm run dev` (`vite` on port `5173`).
- **Build Frontend**: `cd frontend && npm run build` (`vite build` → `frontend/dist/`).
- **Run Backend Tests**: `cd backend && node --test src/tests/accountingEdgeCases.test.js src/tests/accountingIntegrity.test.js src/tests/paymentAccountingAndRouting.test.js src/tests/cashReconciliationAndRestore.test.js src/tests/orderPersistenceAndRouting.test.js src/routes/bankAccountsRouter.test.js src/config/cors.test.js`
- **Run Playwright E2E**: `cd frontend && node node_modules/@playwright/test/cli.js test --config=playwright.config.js`
- **DB Maintenance / Schema Views**: `cd backend && npm run db:views`, `npm run db:maintenance`.

---

## PART 12 — TOP 20 IMPORTANT FUNCTIONS

1. **`apiRequest` (`frontend/src/services/apiClient.js`)** — Central fetch client. Called by all services/pages; calls `getActiveBusinessId()`, attaches `Authorization` & `X-Business-Id`, parses JSON/Blob, throws `.status` errors.
2. **`syncAllFromDatabase` (`frontend/src/services/databaseRepository.js`)** — Hydrates 16 datasets into memory. Called on authenticated boot/`focus` and backup; calls `Promise.allSettled`.
3. **`AuthGuard` (`frontend/src/components/Auth/AuthGuard.jsx`)** — Route protection gate wrapping `MainLayout`. Listens to `AUTH_CHANGED_EVENT`; redirects unauthenticated users to `/login`.
4. **`resolveClientOrigins` (`backend/src/config/cors.js`)** — Resolves CORS allowlist. Called by `backend/src/index.js`; enforces `CLIENT_ORIGIN` in production and rejects `*`.
5. **`requireAuth` (`backend/src/middleware/authMiddleware.js`)** — Verifies JWT Bearer token and checks `revoked_tokens`. Rejects invalid/revoked tokens with `401`.
6. **`businessIdFromRequest` (`backend/src/middleware/authMiddleware.js`)** — Extracts trusted `businessId` from verified `req.user` (preventing forged `X-Business-Id` spoofing).
7. **`savePartyHandler` (`backend/src/routes/partiesRouter.js`)** — Handles `POST/PUT /api/parties`. Validates unique name, verifies foreign `id` ownership (`404`), upserts `parties`, syncs snapshots in a transaction.
8. **`saveItemHandler` (`backend/src/routes/itemsRouter.js`)** — Handles `POST/PUT /api/items`. Verifies foreign `id` ownership (`404`), upserts `inventory_items` & `item_batches`.
9. **`saveTransactionHandler` (`backend/src/routes/transactionsRouter.js`)** — Core accounting write handler (`POST/PUT /api/transactions`). Locks `transactions`/`inventory_items`/`parentTxn` (`FOR UPDATE`), validates linked returns, writes lines/payments/cash/bank/cheques, commits/rolls back, maps `ER_LOCK_DEADLOCK` to `409`.
10. **`router.delete("/:id")` (`backend/src/routes/transactionsRouter.js`)** — Atomic transaction deletion & conversion-graph reversal (`FOR UPDATE` stock, party balance, bank balance, cash/cheque cleanup).
11. **`getPartyBalanceImpact` (`backend/src/utils/partyAccounting.js`)** — Computes signed party receivable/payable delta for `sale`, `purchase`, `payment_in`, `payment_out`, `credit_note`, `debit_note`, and orders (`0`).
12. **`mulMoney` / `calcGstLineExact` (`backend/src/utils/moneyDecimal.js`)** — `BigInt` scaled decimal arithmetic eliminating IEEE-754 half-paise drift (`19.99 * 2.5 = 49.98`).
13. **`resolveCashEntryDirection` (`backend/src/utils/cashTransactionTypes.js`)** — Maps transaction types (`sale`, `credit note`, `debit note`, etc.) to `in`/`out` cash ledger direction.
14. **`initializeDatabaseSchema` (`backend/src/db/initSchema.js`)** — Initializes and verifies all MySQL relational tables and indexes on backend startup.
15. **`handleDownloadPdf` (`frontend/src/pages/Sales/SalePreview.jsx`)** — Generates downloadable vector `jsPDF` invoice (`Invoice_<number>.pdf`) with explicit error feedback.
16. **`generatePartyStatementPdfBlob` (`frontend/src/pages/Parties/PartyDetails.jsx`)** — Builds A4 vector `jsPDF` Party Statement with opening/closing balances and transactions.
17. **`AddPartyModal.save` (`frontend/src/pages/Parties/AddPartyModal.jsx`)** — Validates `partyName`, phone, GSTIN, and duplicate checks; calls `onSave(partyData)` and displays inline errors.
18. **`calculatePartyBalances` (`frontend/src/services/partyBalances.js`)** — Aggregates party receivables/payables over date ranges while excluding `Cancelled` invoices.
19. **`restoreUsvToDatabase` (`backend/src/services/backupRestoreService.js`)** — Restores `.usv` backup datasets atomically into MySQL with ID remapping and rollback on failure.
20. **`checkRateLimit` (`backend/src/services/rateLimiterService.js`)** — Enforces login/OTP rate limits backed by `login_attempts`.

---

## PART 13 — ARCHITECTURE AND CODE QUALITY REVIEW

- **Large Monolithic Components**: `AddSale.jsx` (~4000+ lines), `PartyDetails.jsx` (~2144 lines), `SalePreview.jsx` (~1693 lines), `Reports.jsx` (`Reports-*.js` 546 kB chunk), and `transactionsRouter.js` (~2130 lines) mix UI/state/PDF/SQL in single files.
- **Large Bundle Chunks**: `docs` (`822.75 kB` for `jspdf` + `xlsx`) and `Reports` (`546.22 kB`) exceed 500 kB minified; dynamic `import("xlsx")` / `import("jspdf")` on export click would shrink initial loads.
- **Partial Decimal Migration**: `moneyDecimal.js` is implemented and unit-tested, while legacy UI forms (`AddSale.jsx`) still use `Number` arithmetic until migrated.
- **OneDrive ReparsePoint Hazard on Windows**: Storing Playwright `.spec.js` files as OneDrive cloud placeholders (`Archive, ReparsePoint`) causes `dirent.isFile() === false` and Playwright `0 tests found` unless materialized locally.

---

## PART 14 — INTERVIEW PREPARATION

### A. Project Explanations
- **30-Second**: "USK is a multi-tenant GST accounting, billing, and inventory web app built with React 19, Vite, Express 5, and MySQL across 37 normalized tables. It handles invoicing, partial payments, stock/batch tracking, cash/bank/loan ledgers, 25+ financial/GST reports, and PDF/XLSX exports with ACID transactions and strict tenant isolation."
- **2-Minute**: (Expand on JWT + `revoked_tokens`, `business_id` scoping + `FOR UPDATE` row locks in `transactionsRouter.js`, `BigInt` exact decimal utilities, and Playwright + `node:test` verification.)
- **5-Minute**: (Walk through `main.jsx` auth-gated hydration → `apiClient.js` → Express middleware → `saveTransactionHandler` ACID lifecycle → reversal on `DELETE` → P&L/GST/Balance Sheet aggregation & exports.)

### B. Architecture Questions (20)
1. *Why React + Vite?* Fast HMR, `React.lazy` route splitting, and `manualChunks` control.
2. *Why Express 5 + raw `mysql2` instead of an ORM?* Direct control over `beginTransaction()`, `FOR UPDATE` row locks, and multi-table atomic reversals.
3. *How is multi-tenancy enforced?* Every table carries `business_id`, JWT provides trusted `req.user.businessId`, and upserts verify ownership before `ON DUPLICATE KEY UPDATE`.
4. *Why separate `frontend/` and `backend/` packages?* Independent build/runtime dependencies (`vite` stays a frontend `devDependency`).
5. *How does frontend state stay synced with MySQL?* `databaseRepository.js` runs `syncAllFromDatabase()` on authenticated boot and window `focus`.
6. *Why gate `syncAllFromDatabase()` on `usk_auth_token`?* Prevents 33 unauthenticated `401` API errors on `/login`.
7. *Why use `React.lazy` in `App.jsx`?* Defers loading 65+ heavy accounting pages until visited.
8. *How are feature toggles enforced on routes?* `FeatureRouteGuard` checks `app_settings` before rendering optional modules (e.g. `SaleOrders`, `DeliveryChallans`).
9. *Why proxy `/api` through Vite?* Eliminates cross-origin cookie/CORS friction during local development while keeping relative `/api` paths in `apiClient.js`.
10. *How does `SalePreview.jsx` survive page refresh?* Reads `?id=` query param via `useLocation().search` and fetches `/api/transactions/:id`.
11. *Why replace `html2canvas` with vector `jsPDF` in `handleDownloadPdf`?* `html2canvas` fails on Tailwind v4 `oklch()` colors and produces non-searchable raster PDFs.
12. *How are `.usv` backups compressed?* Client/server use `fflate` compression over normalized relational JSON exports.
13. *Why keep `BACKEND_PORT` separate from `.env` `PORT`?* Allows isolated E2E/test servers to bind alternate ports without editing `.env`.
14. *How are production CORS origins handled?* `resolveClientOrigins()` in `cors.js` strips `localhost`/`devtunnels.ms` and throws if `CLIENT_ORIGIN` is missing in `NODE_ENV=production`.
15. *Why reject `*` in CORS?* Credentialed requests (`credentials: true`) cannot safely combine with wildcard origins.
16. *How are uploads validated?* `express.json({ limit: "35mb" })` and `multer` enforce 10 MB attachment caps.
17. *Why separate migration/DDL privileges from runtime DB privileges?* Limits blast radius in production (`SELECT/INSERT/UPDATE/DELETE` only at runtime).
18. *How are P&L missing historical costs handled?* Explicitly surfaced via data-quality warnings rather than fabricated estimates.
19. *Why run Playwright sequentially (`workers: 1`)?* Prevents dev server contention and shared test-business state races.
20. *How are external integrations isolated in tests?* Mocked/flagged `BLOCKED` (Meta WhatsApp) when live API credentials are absent.

### C. Backend Questions (20)
1. *What middleware runs on every request?* `cors` → `express.json(35mb)` → `optionalAuth` → route `requireAuth`.
2. *How does `requireAuth` handle logged-out tokens?* Checks `revoked_tokens` in MySQL.
3. *What happens if `JWT_SECRET` is missing?* `authMiddleware.js` throws a fatal startup error.
4. *How does `transactionsRouter.js` handle both `POST` and `PUT`?* Both mount `saveTransactionHandler` with `targetId = req.params?.id || body.id`.
5. *How does `saveTransactionHandler` prevent cross-tenant collisions?* Queries `SELECT business_id FROM transactions WHERE id = ? LIMIT 1` and returns `404` on mismatch.
6. *How are linked returns validated?* Locks parent invoice (`FOR UPDATE`), checks compatible type, sums sibling returns (`id <> current`), and rejects over-returns with `400`.
7. *What happens on MySQL deadlock (`errno 1213`)?* `catch` rolls back and returns `409 Conflict` (`CONCURRENT_MODIFICATION`).
8. *How does `DELETE /api/transactions/:id` reverse a converted order chain?* Traverses `conversionReferencesFor()` graph and atomically reverses stock, party balances, and linked cash/bank rows.
9. *What does `PUT /api/bank-accounts/transactions/:id` return?* `409 Conflict` (bank transactions cannot be edited; only reversed via `DELETE`).
10. *What does `DELETE /api/bank-accounts/transactions/:id` do?* Reverses `bank_accounts.current_balance` (`FOR UPDATE`) and deletes linked `cash_in_hand`/`cheques`/`transactions` rows.
11. *How are inactive items blocked?* `saveTransactionHandler` rejects adding inactive items to new transactions.
12. *How does negative-stock enforcement work?* Checks `stopSaleOnNegativeStock` in `app_settings` and locks `inventory_items` `FOR UPDATE`.
13. *How are loan repayments split?* `loan_repayments` stores `amount_paid`, `principal_paid`, `interest_paid`; only `principal_paid` reduces `loan_accounts.current_balance`.
14. *How does `cash-to-bank` transfer affect Cash-in-Hand?* Atomically inserts the matching `cash_in_hand` decrease row in `bankAccountsRouter.js`.
15. *How are duplicate party names prevented?* Normalized case/whitespace uniqueness check in `partiesRouter.js` + `uq_parties_biz_name`.
16. *Why is `bcryptjs` used?* Pure-JS bcrypt password hashing (`10` rounds) with zero native build issues.
17. *How is login brute-force mitigated?* `rateLimiterService.js` records/checks `login_attempts`.
18. *What happens if an inventory adjustment is edited?* `inventoryAdjustmentsRouter.js` locks old row `FOR UPDATE`, reverts old delta, then applies new delta.
19. *How are HSN codes initialized?* `seedDefaultHsnCodes()` runs after `server.listen()`.
20. *How does `DELETE /api/transactions/:id` behave on repeated calls?* Idempotent: `existingRows` is empty, returns `200` with `deletedIds: []` and zero double reversal.

### D. Database Questions (15)
1. *How many tables exist?* 37 normalized tables in `vyapaar`.
2. *Why no JSON columns in core relational tables?* Line items (`transaction_items`), payments (`transaction_payments`), batches (`item_batches`), and repayments (`loan_repayments`) are normalized for SQL indexing and ACID integrity.
3. *Why do `parties` and `inventory_items` have composite indexes on `(business_id, ...)`?* Every tenant query filters by `business_id` first.
4. *Why did `ON DUPLICATE KEY UPDATE` pose a cross-tenant risk?* Tables with `PRIMARY KEY (id)` or `(business_id, id)` can collide or insert shadow rows if `business_id` ownership isn't checked before `INSERT`.
5. *How are partial-write failures prevented?* `conn.beginTransaction()` + `conn.rollback()`.
6. *Why use `FOR UPDATE` on `transactions` and `inventory_items`?* Prevents lost updates and over-returns under concurrent requests.
7. *How is `Vyapaar` backup/restore verified safely?* Restored all 37 tables into `vyapaar_restore_test` (`CREATE TABLE ... LIKE` + `INSERT ... SELECT`) and verified row-count parity before dropping.
8. *What does `revoked_tokens` store?* Logged-out JWTs so they cannot be reused before expiration.
9. *What does `audit_trails` track?* User actions for compliance and `VerifyMyData`.
10. *How are unit conversions stored?* `unit_conversions` (`business_id`, `unit`, `to_unit`, `factor`) resolved by `resolveUnitMultiplier()`.
11. *Why store `document_number` and `transaction_date` indexed by `business_id`?* Fast report date-range filtering and invoice lookups.
12. *How are cancelled transactions preserved?* Flagged via `payment_status` / `status` (`Cancelled`) and excluded by `isCancelledStatus()`.
13. *What child tables link to `transactions`?* `transaction_items`, `transaction_payments`, `cash_in_hand`, `bank_transactions`, `cheques`.
14. *What child tables link to `loan_accounts`?* `loan_repayments`.
15. *Why separate `DB_USER` privileges in production?* Runtime only needs DML (`SELECT, INSERT, UPDATE, DELETE`), not DDL (`CREATE, DROP, ALTER`).

### E. Business Logic Questions (20)
1. *Why did `2.5 * 19.99` round to `49.97` in raw JS?* IEEE-754 represents it as `49.974999999999994`; `moneyDecimal.js` `BigInt` scaling gives exact `49.98`.
2. *How does GST-exclusive differ from GST-inclusive?* Exclusive: `tax = net * rate/100`, `total = net + tax`; Inclusive: `taxable = gross / (1 + rate/100)`, `tax = gross - taxable`.
3. *How is CGST/SGST split?* Equal halves of GST (`cgst = round2(gst/2)`, `sgst = gst - cgst`) for intra-state; IGST for inter-state.
4. *How do Estimate, Sale Order, and Purchase Order affect stock & balances?* Strictly `0` until converted into a Sale/Purchase (`orderPersistenceAndRouting.test.js`).
5. *How does a Sale affect customer balance?* Increases receivable by `balance_amount` (`total - paid`).
6. *How does a Purchase affect supplier balance?* `getPartyBalanceImpact("purchase", balance, paid, total)` returns `-balance` (payable).
7. *How does a Credit Note (Sale Return) affect stock and receivable?* Stock `+qty`, receivable `-balance`, cash direction `out` if refunded.
8. *How does a Debit Note (Purchase Return) affect stock and payable?* Stock `-qty`, payable `+balance` (reduces amount owed), cash direction `in` if refunded.
9. *How is `Paid + Balance === Total` maintained?* Validated on form (`received <= finalTotal`) and persisted in `transactions`.
10. *What happens if a customer over-returns via API?* `transactionsRouter.js` rejects with `400` (`Return quantity exceeds remaining returnable quantity`).
11. *Are standalone Credit/Debit Notes allowed?* Yes, when no `linkedInvoiceId`/`billId`/`poNumber` is attached.
12. *How does `Payment In` affect party balance?* Reduces customer balance by `-paidAmount`.
13. *How does `Payment Out` affect party balance?* Moves supplier balance by `+paidAmount` toward `0`.
14. *How do cancelled invoices affect reports?* Excluded from active revenue, receivables, and stock/cash movements.
15. *How does `Loan Repayment` affect Profit & Loss vs Balance Sheet?* Principal reduces Loan Liability; Interest increases Finance Expense on P&L.
16. *Why does P&L show `Not available` for Opening/Closing stock when snapshots are missing?* Intentionally avoids fabricating stock values from current prices (`accountingIntegrity.test.js`).
17. *How does `Inventory Adjustment` (`add` vs `reduce`) update stock?* `add` adds `+qty`, `reduce` subtracts `-qty`, and `DELETE` reverses that exact delta.
18. *How does `Delivery Challan` affect stock?* Reduces stock (`isStockReducingTxn`) without billing revenue until converted.
19. *What happens when editing a transaction's party?* Reverses impact from old `party_id` and applies new impact to new `party_id` (`paymentAccountingAndRouting.test.js`).
20. *Why does `Debit_Notes_*.xlsx` now have headers when empty?* `PurchaseReturns.jsx` falls back to `aoa_to_sheet` with 9 headers + explanatory row.

### F. Security Questions (10)
1. *What happens if a client sends a forged `X-Business-Id` header?* Ignored by `businessIdFromRequest(req)` when JWT is verified.
2. *How was the cross-tenant `ON DUPLICATE KEY UPDATE` bug fixed?* Added `SELECT business_id FROM <table> WHERE id = ? LIMIT 1` → `404` across all `10` routers.
3. *How are passwords stored?* Hashed with `bcryptjs` (`users.password_hash`); never stored or returned in plaintext.
4. *How does logout invalidate a JWT?* Inserts token into `revoked_tokens` table via `POST /api/auth/logout`.
5. *What prevents unauthenticated access to `/dashboard`?* `AuthGuard.jsx` redirects to `/login` and `requireAuth` returns `401` on API routes.
6. *Why is `JWT_SECRET` checked at startup?* Fails closed (`FATAL` error) if misconfigured.
7. *How is SQL injection prevented?* Parameterized `?` queries throughout `mysql2`.
8. *What does production CORS block?* Blocks `localhost`, `devtunnels.ms`, and `*` when `NODE_ENV=production`.
9. *Where are E2E credentials stored?* Git-ignored `frontend/.env.e2e` (never committed).
10. *What file upload limits exist?* `express.json({ limit: "35mb" })` and 10 MB `multer` attachment limit.

### G. Debugging Scenarios (10)
1. *Playwright reports `Total: 0 tests in 0 files` inside OneDrive:* Check `Get-Item *.spec.js` for `ReparsePoint`; materialize files locally so `dirent.isFile() === true`.
2. *`/login` logs 401 errors on mount:* Check `main.jsx` and `databaseRepository.js` for sync calls running before `usk_auth_token` exists.
3. *`AddPartyModal` Save clicks do nothing and show no toast:* Inline `setError("Party name is required.")` triggered because Playwright matched the page search input (`.first()`) instead of the modal input (`.last()`).
4. *`Save` on `AddSale` records `paid_amount = 0` instead of `50`:* The `Received` checkbox wasn't checked before filling `input[inputmode="decimal"]`.
5. *`Download PDF` on `SalePreview` opens print dialog instead of downloading:* `html2canvas` threw on Tailwind v4 `oklch()` colors and triggered `window.print()` fallback (fixed with vector `jsPDF`).
6. *`SalePreview` is blank after page reload at `?id=...`:* `useLocation().state` clears on reload; must fetch `/api/transactions/:id` from `search` query param (fixed).
7. *Concurrent return returns `500 Deadlock`:* MySQL lock contention on `transactions`; catch `errno 1213` and return `409 Conflict` (`CONCURRENT_MODIFICATION`).
8. *`PUT /api/parties/:id` with another tenant's ID returns `200`:* Missing `business_id` ownership check before `ON DUPLICATE KEY UPDATE` (fixed).
9. *`frontend` production build fails after `npm ci --omit=dev`:* `vite` is in `devDependencies`; run `npm ci` then `npm run build`.
10. *`databaseEndpoints.test.js` fails with `ETIMEDOUT`:* Test runner executed inside a network-isolated sandbox without access to `127.0.0.1:3306`.

---

## PART 15 — MY LEARNING ROADMAP

1. **Beginner (React & App Flow)**: Read `frontend/src/main.jsx`, `App.jsx`, `AuthGuard.jsx`, and `apiClient.js` to trace how routes, tokens, and `X-Business-Id` work.
2. **Intermediate (Express, Middleware & MySQL)**: Read `backend/src/index.js`, `authMiddleware.js`, `cors.js`, and `partiesRouter.js` to understand request pipelines and parameterized SQL.
3. **Advanced (Accounting, Locking & Tenant Isolation)**: Study `transactionsRouter.js` (`saveTransactionHandler` & `DELETE /:id`), `partyAccounting.js`, `moneyDecimal.js`, and `bankAccountsRouter.js` to master `beginTransaction()`, `FOR UPDATE`, and reversals.
4. **Interview-Ready (Testing & Trade-Offs)**: Walk through `accountingEdgeCases.test.js`, `bankAccountsRouter.test.js`, and `frontend/e2e/usk-real-operations.spec.js` and practice explaining the trade-offs in Part 13 & Part 14.

---

### Inspection Summary & Evidence Gaps
- **Verified Directly from Source & Live Execution**: Frontend entry/routing/exports, Backend server/middleware/CORS/routers, 37 MySQL tables/indexes, 45 backend accounting/CORS tests, 11 live MySQL schema tests, 8 Playwright E2E tests, 15 parsed PDF/XLSX exports, and separate-schema restore (`37/37` tables).
- **Not Established / Externally Blocked**: Meta WhatsApp (`3` tests blocked without live API credentials), Google Drive/SMTP live sends (credential-dependent), and 20 secondary report XLSX sub-views not individually binary-parsed in Playwright.
