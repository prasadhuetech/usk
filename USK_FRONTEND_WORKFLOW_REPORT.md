# USK — Frontend Workflow Report

**Command**: `cd frontend; node node_modules/@playwright/test/cli.js test --config=playwright.config.js`  
**Result**: **8 PASS, 0 FAIL, 0 SKIPPED** (`1.2m`) | **Frontend Build**: **PASS** (`5.65s`, `692` modules)

| Playwright Test | Classification | Duration |
|---|---|---|
| Login page loads without console or `401` errors | **VERIFIED END TO END** | `1.8s` |
| Unauthenticated `/dashboard` redirects to `/login` (`0` `401`s) | **VERIFIED END TO END** | `1.6s` |
| Invalid/expired token rejected on `/dashboard` | **VERIFIED END TO END** | `3.1s` |
| Authenticated login, reload session restoration, logout, redirect | **VERIFIED END TO END** | `5.6s` |
| Navigation across Parties, Items, Purchase, Sales, P&L, Reports (`0` 500s) | **VERIFIED END TO END** | `17.8s` |
| Forged `x-business-id` header isolation | **VERIFIED END TO END** | `8.4s` |
| Purchase (`20 @ ₹10`), Sale (`5 @ ₹20 + 18% GST`, `₹50` paid), Reports, Sale & Purchase reversals | **VERIFIED END TO END** | `22.2s` |
| Direct Business B ID isolation (`GET`, `PUT`, `DELETE`) | **VERIFIED END TO END** | `2.3s` |
