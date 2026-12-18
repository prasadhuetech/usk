# USK — UX and Performance Audit

- **Mobile Responsive Layout Check (`390x844` Playwright)**: Navigated `/login`, `/dashboard`, `/parties/party-details`, `/items`, `/sales/sale-invoices`, `/reports/profit-and-loss` — **`MOBILE_390x844_ERRORS: 0`** (**VERIFIED END TO END**).
- **Database Indexes (`SHOW INDEX`)**: All 7 core tables have composite `(business_id, ...)` indexes.
- **Production Bundle (`vite build`)**: `692` modules in `5.65s`; `docs` (`822.75 kB`) and `Reports` (`546.13 kB`) remain the largest chunks.
