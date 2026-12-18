# USK — Frontend to Backend Coverage Map

- **Login / Session (`AuthPage.jsx`, `AuthGuard.jsx`)** → `POST /api/auth/login`, `POST /api/auth/logout` → `users`, `revoked_tokens` (**VERIFIED END TO END**)
- **Parties (`PartyDetails.jsx`, `AddPartyModal.jsx`)** → `GET/POST/PUT/DELETE /api/parties` → `parties` (**VERIFIED END TO END**)
- **Items (`ItemsDashboard.jsx`, `AddItem.jsx`)** → `GET/POST/PUT/DELETE /api/items` → `inventory_items`, `item_batches` (**VERIFIED END TO END**)
- **Purchase (`AddPurchase.jsx`, `PurchaseBills.jsx`)** → `POST/DELETE /api/transactions` → `transactions`, `transaction_items`, `inventory_items`, `parties` (**VERIFIED END TO END**)
- **Sale (`AddSale.jsx`, `SaleInvoices.jsx`)** → `POST/DELETE /api/transactions` → `transactions`, `transaction_items`, `transaction_payments`, `inventory_items`, `parties` (**VERIFIED END TO END**)
- **Returns (`SaleReturns.jsx`, `PurchaseReturns.jsx`)** → `POST /api/transactions` (`FOR UPDATE` parent lock) → `transactions`, `transaction_items`, `inventory_items` (**VERIFIED AT API LEVEL**)
- **Cash & Bank (`BankAccounts.jsx`, `CashInHand.jsx`, `Cheques.jsx`, `LoanAccounts.jsx`)** → `/api/bank-accounts/*`, `/api/cash-bank/*` → `bank_accounts`, `bank_transactions`, `cash_in_hand`, `cheques`, `loan_accounts`, `loan_repayments` (**VERIFIED AT API LEVEL**)
- **Reports (`Reports.jsx`, `ProfitAndLossReport.jsx`, `AllTransactionsReport.jsx`)** → `/api/reports`, `/api/balance-sheet` → read-only aggregation (**PARTIALLY VERIFIED**)
