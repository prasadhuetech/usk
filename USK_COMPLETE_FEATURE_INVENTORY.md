# USK — Complete Feature Inventory

| Domain | Frontend Routes | Backend Mounts | Core Tables | Classification |
|---|---|---|---|---|
| **Auth & Session** | `/login`, `/register` | `/api/auth` | `users`, `businesses`, `email_verifications`, `password_resets`, `login_attempts`, `revoked_tokens` | **VERIFIED END TO END** |
| **Company Profile & Settings** | `/company-profile`, `/edit-profile`, `/settings` | `/api/settings` | `company_profiles`, `company_profile_assets`, `app_settings` | **VERIFIED AT API LEVEL** |
| **Parties & Balances** | `/parties/party-details` | `/api/parties` | `parties` | **VERIFIED END TO END** |
| **Items, HSN & Units** | `/items` | `/api/items`, `/api/hsn`, `/api/units`, `/api/inventory-adjustments` | `inventory_items`, `item_batches`, `hsn_codes`, `units`, `unit_conversions`, `inventory_adjustments` | **VERIFIED END TO END** |
| **Sales & POS** | `/sales/sale-invoices`, `/sales/sale-invoices/new`, `/sales/pos`, `/sales/payment-in` | `/api/transactions`, `/api/pos` | `transactions`, `transaction_items`, `transaction_payments`, `pos_drafts` | **VERIFIED END TO END** |
| **Estimates, Orders & Challans** | `/sales/estimate-quotation`, `/sales/proforma-invoice`, `/sales/sale-order`, `/sales/delivery-challan` | `/api/transactions` | `transactions`, `transaction_items` | **VERIFIED AT API LEVEL** |
| **Purchase & Expenses** | `/purchase-expense/*` | `/api/transactions`, `/api/expense-categories`, `/api/expense-items` | `transactions`, `transaction_items`, `expense_categories`, `expense_items` | **VERIFIED END TO END** |
| **Cash, Bank, Cheques & Loans** | `/cash-bank/*` | `/api/bank-accounts`, `/api/cash-bank` | `bank_accounts`, `bank_transactions`, `cash_in_hand`, `cheques`, `loan_accounts`, `loan_repayments` | **VERIFIED AT API LEVEL** |
| **Reports (`25+` views)** | `/reports/*` | `/api/reports`, `/api/balance-sheet` | `transactions`, `transaction_items`, `parties`, `inventory_items`, `balance_sheet_accounts` | **PARTIALLY VERIFIED** |
| **Backup & Utilities** | `/sync-share-backup/*`, `/utilities/*` | `/api/backup`, `/api/utilities/tally`, `/api/maintenance`, `/api/audit-trail` | `audit_trails`, `tally_import_batches`, `migration_logs` | **VERIFIED AT DB/UNIT LEVEL** |
| **External Integrations** | `/parties/whatsapp-connect`, `/parties/usk-network` | `/api/whatsapp-business`, `/api/meta-business`, `/api/google-business` | `business_files` | **BLOCKED** (live API credentials required) |
