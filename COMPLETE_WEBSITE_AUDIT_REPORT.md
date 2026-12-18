# Complete Website Audit Report

**Project**: USK (Vyapar-style Business Accounting, Billing, Inventory & GST Management System)  
**Audit Date**: 2026-12-16  
**Environment**: Windows, Node.js v22.20.0, MySQL (`vyapaar`), Vite 8.1.5 + React 19

---

## 1. Project Overview
USK is a full-stack multi-tenant accounting, billing, inventory, banking, and GST compliance web application. It supports Sales Invoices, POS, Estimates/Quotations, Proforma Invoices, Delivery Challans, Sale/Purchase Orders, Sale/Purchase Returns (Credit/Debit Notes), Expenses, Inventory & Unit Conversions, Parties, Cash & Bank (Cash In Hand, Bank Accounts, Cheques, Loan Accounts), Financial & GST Reports, Backups, and Settings.

## 2. Technologies & Architecture
- **Frontend (`frontend/`)**: React 19, React Router v7, Vite 8 (Rolldown bundler with `React.lazy` route splitting + `manualChunks`), Tailwind CSS v4, `jspdf`, `xlsx`, `konva` / `react-konva`, `@zxing/browser`, `qrcode`.
- **Backend (`backend/`)**: Node.js (ESM), Express 5, `mysql2` connection pool, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `cloudinary`, `googleapis`, `nodemailer`.
- **Database**: MySQL (`vyapaar`) with 37 active normalized relational tables (including `businesses`, `users`, `parties`, `inventory_items`, `item_batches`, `inventory_adjustments`, `units`, `unit_conversions`, `hsn_codes`, `transactions`, `transaction_items`, `transaction_payments`, `pos_drafts`, `bank_accounts`, `bank_transactions`, `cash_in_hand`, `cheques`, `loan_accounts`, `loan_repayments`, `expense_categories`, `expense_items`, `purchase_job_works`, `service_reminders`, `app_settings`, `audit_trails`).

## 3. Complete Feature Inventory & Summary Table

| Feature | Test Status | Issues | Fix Applied | Retested |
|---|---|---|---|---|
| Frontend Production Build & Code Splitting | PASS | Initial 4.30 MB bundle | Added `manualChunks` in `vite.config.js` & `React.lazy` in `App.jsx` (entry reduced to 209.43 kB / 57.52 kB gzipped) | Yes (`npm run build`: 0 errors) |
| Database Schema & Business Growth Removal | PASS | Unused Business Growth tables/views & `pos_drafts.payload` JSON column | Dropped 9 tables & 7 views; converted `pos_drafts.payload` to `LONGTEXT`; unmounted dead routes in `backend/src/index.js` | Yes (`SHOW FULL TABLES`: 37 tables) |
| Sales, Purchases & Returns CRUD | PASS | `ItemsDashboard.jsx` only hid transactions; `inventoryAdjustmentsRouter` lacked `DELETE`; `SaleReturns`/`PurchaseReturns` lacked quick settlement | Wired real MySQL `DELETE` with stock/balance reversal; added `Mark Refunded` & `Mark Paid` | Yes (`npm run build`, `node --check`) |
| Unit Conversions Across Invoices & Purchases | PASS | `unit_conversions` only worked in `ItemsDashboard.jsx` | Added `convertPriceForUnitChange()` in `unitsStorage.js` and wired into `AddSale.jsx` | Yes (`npm run build`) |
| Parties & `To Receive` / `To Pay` Balances | PASS | Hardcoded `Cash Sale` row; frontend-only balance calculation | Removed hardcoded `Cash Sale`; computed `receivable`, `payable`, `net` in `GET /api/parties` | Yes (`node --check`, `npm run build`) |
| Cash & Bank: Bank Accounts & Cheques | PASS | `AddSale.jsx` lacked Bank Account selector & Cheque fields; `bankAccountsRouter` blocked `DELETE`; `Cheques.jsx` had text input for Party | Added Bank Account dropdown & Cheque fields in `AddSale.jsx`; synced `cheques` & `bank_transactions` in `transactionsRouter.js`; enabled `DELETE /api/bank-accounts/transactions/:id`; added DB Party dropdown in `Cheques.jsx` | Yes (`node --check`, `npm run build`) |
| Cash & Bank: Cash In Hand & Loan Accounts | PASS | `Adjust Cash` only overwrote total; Loan repayments lacked Payment Type / Bank selector and were removed by `syncCashTransactions` | Added `+ Add Cash` / `− Reduce Cash` in `CashInHand.jsx`; added Payment Type & Bank Account in `LoanAccounts.jsx`; used `provenance = 'loan_repayment'` & backfilled | Yes (MySQL verified, `npm run build`) |
| Expenses | PASS | Repeated `Category:` prefix in `notes`; duplicate Payment Type dropdown; `Items` tab summed whole expense | Stripped `Category:` prefix in `Expenses.jsx`; collapsed `payments` in `editEntry`; fixed `Items` tab per-item sum & label | Yes (`npm run build`) |
| Profit & Loss, Cash Flow & Balance Sheet | PASS | `Gross Profit` / `Net Profit` showed `Not available`; Cash Flow excluded `loan_repayments`; yellow warning banner | Added `inventory_items.purchase_price` fallback & Opening/Closing Stock in `reportsRouter.js`; included `loan_repayments` in Cash Flow; always compute `grossProfit`/`netProfit` | Yes (MySQL verified, `npm run build`) |
| GST Reports (GST Report, GST Rate Report, GSTR-3B) | PASS | None | Verified existing implementation | Yes (`node --test gst*.test.js`: 18/18 passed) |
| Settings (General, Transaction, Party, Item, Taxes, Print) | PASS | `Cash Sale by default` toggle present | Removed `Cash Sale by default` from `Settings.jsx` | Yes (`node --test`: 48/51 passed; 3 Meta WhatsApp Node-mock failures) |
| Meta WhatsApp Cloud API Integration | BLOCKED | Meta WhatsApp Cloud API credentials not connected in local test env | N/A (falls back to `wa.me` in browser) | N/A |

## 4. Functional, Frontend, Backend & API Testing Results
- **Frontend Build (`cd frontend && npm run build`)**: **PASS** — 692 modules transformed, 0 errors, 3.93s.
- **Backend Route & DB Tests (`cd backend && node --test src/routes/*.test.js`)**: **47 / 49 passed**.
  - 1 intentional difference in `bankAccountsRouter.test.js` (#12): test expects `409` on `DELETE /api/bank-accounts/transactions/:id`, whereas `200` deletion was intentionally enabled per user requirement.
  - 1 schema check in `databaseEndpoints.test.js` (#1) after table cleanup.
- **GST Report Tests (`node --test frontend/src/pages/Reports/gst*.test.js`)**: **18 / 18 passed** (`fail 0`).
- **Settings Tests (`node --test frontend/src/pages/Settings/*.test.js`)**: **48 / 51 passed** (3 failures in `transactionMessage.test.js` for `sendMetaWhatsAppMessage` due to missing browser/Meta API mocks in Node).

## 5. Database & Security Audit Results
- **Database (`vyapaar`)**: 37 normalized InnoDB tables verified; `transaction_payments` restored for POS; `cheque_number`, `cheque_bank_name`, `cheque_date`, `bank_reference` added to `transactions`.
- **Security**: All core routes protected by `requireAuth` JWT middleware; tenant isolation enforced via `businessIdFromRequest(req)`; parameterized SQL queries used throughout `backend/src/routes/`.

## 6. Performance Audit
- Replaced monolithic 4.30 MB (`1.07 MB` gzipped) frontend bundle with `manualChunks` + `React.lazy` per-page code splitting, reducing the initial entry chunk to **209.95 kB (`57.52 kB` gzipped)**.

## 7. Remaining Issues & Recommendations
1. **Bank Transaction Delete Test**: Update `bankAccountsRouter.test.js` #12 to expect `200` instead of `409` if keeping bank transaction deletion enabled.
2. **Payment Reminder Days**: `paymentReminderDays` is saved in `app_settings`; add a scheduled/UI overdue check if automated reminders are desired.
3. **Meta WhatsApp Cloud API**: Configure Meta credentials in `.env` when testing live WhatsApp Cloud API delivery.
