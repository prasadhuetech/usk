# USK — Complete Application Inventory

## 1. Frontend Routes (`frontend/src/App.jsx`)
- **Public / Auth**: `/login`, `/register`, `/privacy-policy`, `/terms`, `/data-deletion`
- **Core / Dashboard**: `/dashboard`, `/company-profile`, `/edit-profile`, `/settings`
- **Parties**: `/parties/party-details`, `/parties/whatsapp-connect`, `/parties/usk-network`
- **Inventory**: `/items` (Products, Services, Units)
- **Sales**: `/sales/sale-invoices`, `/sales/sale-invoices/new`, `/sales/sale-invoices/preview`, `/sales/estimate-quotation`, `/sales/proforma-invoice`, `/sales/payment-in`, `/sales/sale-order`, `/sales/delivery-challan`, `/sales/sale-return-credit-note`, `/sales/pos`
- **Purchase & Expense**: `/purchase-expense/purchase-bills`, `/purchase-expense/purchase-bills/new`, `/purchase-expense/payment-out`, `/purchase-expense/expenses`, `/purchase-expense/purchase-order`, `/purchase-expense/purchase-return-debit-note`
- **Cash & Bank**: `/cash-bank/bank-accounts`, `/cash-bank/cash-in-hand`, `/cash-bank/cheques`, `/cash-bank/loan-accounts`
- **Sync / Backup & Utilities**: `/sync-share-backup/backup-to-computer`, `/sync-share-backup/backup-to-drive`, `/sync-share-backup/restore-backup`, `/utilities/import-items`, `/utilities/export-items`, `/utilities/export-to-tally`, `/utilities/import-parties`, `/utilities/import-from-tally`, `/utilities/verify-my-data`, `/utilities/update-items-in-bulk`, `/utilities/barcode-generator`
- **Reports (`25+` report views)**: Sale, Purchase, All Transactions, Profit & Loss, Bill Wise Profit, Cash Flow, Balance Sheet, GSTR-3B, All Parties, Party Statement, Party Report By Item, Party Wise P&L, Batch Expiry, Sale/Purchase By Party & Group, Stock Summary, Item Report By Party, Item Wise P&L, Item Category P&L, Low Stock Summary, Stock Detail, Item Detail, Loan Statement, Sale/Purchase Orders, Expense, Expense Category, GST Rate, GST Report.

## 2. Backend API Mounts (`backend/src/index.js`)
`/api/auth`, `/api/google-business`, `/api/meta-business`, `/api/meta/ads`, `/api/whatsapp-business`, `/api/whatsapp`, `/api/parties`, `/api/items`, `/api/pos`, `/api/transactions`, `/api/service-reminders`, `/api/bank-accounts`, `/api/settings`, `/api/migration`, `/api/dashboard`, `/api/cash-bank`, `/api/units`, `/api/inventory-adjustments`, `/api/audit-trail`, `/api/reports`, `/api/backup`, `/api/hsn`, `/api/purchase-job-works`, `/api/balance-sheet`, `/api/expense-categories`, `/api/expense-items`, `/api/maintenance`, `/api/database/maintenance`, `/api/utilities/tally`.

## 3. MySQL Relational Schema (`37` Tables)
`app_settings`, `audit_trails`, `balance_sheet_accounts`, `bank_accounts`, `bank_transactions`, `business_files`, `businesses`, `cash_in_hand`, `cheques`, `company_profile_assets`, `company_profiles`, `email_verifications`, `expense_categories`, `expense_items`, `hsn_codes`, `inventory_adjustments`, `inventory_items`, `item_batches`, `loan_accounts`, `loan_repayments`, `login_attempts`, `migration_logs`, `parties`, `password_resets`, `pos_drafts`, `purchase_job_work_items`, `purchase_job_works`, `revoked_tokens`, `service_reminder_history`, `service_reminders`, `tally_import_batches`, `transaction_items`, `transaction_payments`, `transactions`, `unit_conversions`, `units`, `users`.
