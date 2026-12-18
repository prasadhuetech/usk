# USK — Performance Report

## 1. Database Indexing (`SHOW INDEX` Verified)
All core high-volume tables (`transactions`, `transaction_items`, `parties`, `inventory_items`, `bank_transactions`, `cash_in_hand`, `cheques`) have composite `(business_id, ...)` indexes (`idx_txns_biz_type`, `idx_txns_party`, `idx_txns_date`, `idx_txn_items_txn`, `idx_txn_items_item`, `uq_parties_biz_name`, `idx_items_biz`, `idx_bank_tx_biz`, `idx_cash_biz`, `idx_cheques_biz`).

## 2. Frontend Bundle Measurements (`vite build`)
- `692` modules transformed in `4.96s`.
- Route-level `React.lazy` code-splitting is active in `frontend/src/App.jsx`.
- **Observed Large Chunks (> 500 kB minified)**:
  - `dist/assets/docs-DV18x23A.js`: `822.75 kB` (`270.76 kB` gzip — `jspdf` + `xlsx`)
  - `dist/assets/Reports-DB8NtpN7.js`: `546.13 kB` (`102.57 kB` gzip)

## 3. Startup & Sync Efficiency
- Gating `syncAllFromDatabase()` behind `usk_auth_token` in `main.jsx` and `databaseRepository.js` eliminated `33` wasted unauthenticated HTTP requests on `/login` and unauthenticated `window.focus` events.
