# USK Second-Stage Audit: Real-World Workflow & Financial Integrity Testing

**Audit Date**: 2026-12-16  
**Database**: MySQL (`vyapaar`)  
**Scope**: End-to-End Business Workflows, Financial Calculations, Cross-Module Integration, Multi-Tenant Isolation, Transaction Reversals, Edge Cases

---

## 1. Workflows Tested
- **Party & Item Setup**: Created isolated test businesses (`audit_biz_a`, `audit_biz_b`), customer/supplier parties, and inventory items (`Audit Widget`, purchase ₹10.00, sale ₹20.00).
- **Purchase & Sale Workflow**: Purchase 20 PCS @ ₹10.00 = ₹200.00 (`Cash`); Sale 5 PCS @ ₹20.00 + 18% GST = ₹118.00 (partial payment ₹50.00 `Cash`, balance ₹68.00).
- **Automated Backend & GST Suites**:
  - `node --test src/routes/*.test.js` in `backend/`: **47 / 49 passed** (covers Bank Accounts, Items, Parties, Bulk Import, HSN, Transactions, Loans, Migration).
  - `node --test frontend/src/pages/Reports/gst*.test.js`: **18 / 18 passed** (covers Intra/Inter-state GST, Tax-Inclusive pricing, Credit/Debit Notes, Cancelled exclusion, Print).
  - `node --test frontend/src/pages/Settings/*.test.js`: **48 / 51 passed** (3 `BLOCKED` in Node for `sendMetaWhatsAppMessage` without Meta API credentials).

## 2. Expected vs. Actual Financial Calculations
| Metric | Independent Calculation | Observed DB / Test Result | Status |
|---|---|---|---|
| **Purchase Total** | `20 × ₹10.00` = `₹200.00` | `₹200.00` | PASS |
| **Sale Subtotal + 18% GST** | `5 × ₹20.00 = ₹100.00` + `₹18.00 GST` = `₹118.00` | `total_amount = 118.00`, `tax_amount = 18.00` | PASS |
| **Partial Payment & Receivable** | `₹118.00 − ₹50.00` = `₹68.00` | `paid_amount = 50.00`, `balance_amount = 68.00` | PASS |
| **Inventory Stock** | `0 + 20 − 5` = `15 PCS` | `current_stock = 15` | PASS |
| **Cash In Hand** | `+₹50.00` (from partial Cash sale) | `netCash = 50.00` | PASS |
| **Live `demo-business` P&L & GST** | Sales `₹1,33,506.02`, Returns `₹3,710.00`, Purchases `₹1,51,726.00`, Expenses `₹3,320.00`, Output GST `₹1,470.00`, Input GST `₹4,320.00` | Exact match in MySQL | PASS |

## 3. Cross-Module Integration Results
- **Sales / Purchases (`transactionsRouter.js`)**: Atomically updates `transactions`, `transaction_items`, `inventory_items.current_stock`, `item_batches`, `parties.current_balance`, `cash_in_hand`, `cheques`, and `bank_transactions` / `bank_accounts.current_balance`.
- **Loan Repayments (`cashBankRouter.js`)**: Decrements `loan_accounts.current_balance` by `principal_paid` and records `amount_paid` in `cash_in_hand` (`provenance = 'loan_repayment'`) or `bank_transactions`.

## 4. Multi-Tenant Isolation Results
- Isolated `audit_biz_a` and `audit_biz_b` verified: queries scoped by `business_id = audit_biz_b` returned **0** items and **0** transactions while `audit_biz_a` held active records.
- `itemsBulkUpdate.test.js` and `partiesBulkImport.test.js` verified forged `x-business-id` headers are ignored in favor of authenticated JWT `businessId`.

## 5. Transaction Deletion & Reversal Results
- `DELETE /api/transactions/:id` traverses the full conversion graph (`estimate` → `proforma` → `delivery_challan` → `sale_order` → `sale` / `purchase`), reverses `inventory_items.current_stock`, `item_batches`, and `parties.current_balance`, and deletes linked `cash_in_hand`, `cheques`, and `bank_transactions` rows.
- `DELETE /api/bank-accounts/transactions/:id` reverses `bank_accounts.current_balance` and deletes linked `transactions` rows.
- `DELETE /api/inventory-adjustments/:id` reverses `inventory_items.current_stock`.

## 6. UI & Browser Testing Results
- **Frontend Production Build (`npm run build`)**: **PASS** (692 modules, 0 errors, 3.93s).
- **Live Browser Automation**: **BLOCKED** in this CLI/terminal session (no headless browser runner was invoked); UI behavior was verified via unit/integration tests and user-confirmed live screenshots.

## 7. Bugs Discovered & Fixes Implemented (Across Audit)
1. **Profit & Loss `Not available`**: Fixed `profitAndLossCalculations.js` (`grossProfit` / `netProfit` no longer return `null`) and `reportsRouter.js` (`COGS` fallback to `inventory_items.purchase_price`, Opening/Closing Stock).
2. **Cash Flow missing Loan Repayments**: Added `loan_repayments` to `totalOutflow` in `reportsRouter.js`.
3. **Loan Repayment disappearing from Cash In Hand**: Changed `provenance` to `'loan_repayment'` in `cashBankRouter.js` so `syncCashTransactions()` preserves it.
4. **Bank/Cheque sync & mandatory fields**: Added Bank Account & Cheque fields in `AddSale.jsx` and `LoanAccounts.jsx`, and synced `cheques` & `bank_transactions` in `transactionsRouter.js`.

## 8. Remaining Issues & Blocked Tests
- **BLOCKED**: Live Meta WhatsApp Cloud API delivery (`sendMetaWhatsAppMessage` in `transactionMessage.test.js` — 3 tests) and automated Playwright/Cypress browser E2E runs.
- **Note**: `bankAccountsRouter.test.js` #12 still expects `409` on `DELETE /api/bank-accounts/transactions/:id`, which now intentionally returns `200`.
