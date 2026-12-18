# USK — Authenticated E2E Final Report

**Date**: 2026-12-16  
**Command**: `cd frontend && npx playwright test`  
**Result**: **3 PASS, 0 FAIL, 1 SKIPPED** (`12.8s`)

---

## 1. Executed Tests
1. `Login page loads without console or 401 network errors` — **PASS** (`4.2s`)
2. `Unauthenticated access to /dashboard redirects to /login without 401 errors` — **PASS** (`1.4s`)
3. `Invalid/expired token cannot access protected /dashboard` — **PASS** (`3.3s`)

---

## 2. Blocked / Skipped Tests (Credentials Unavailable)
`E2E_EMAIL` and `E2E_PASSWORD` environment variables are not set in the current environment, so no credentials were fabricated and the following tests remain **BLOCKED / SKIPPED**:
- `Authenticated login, session restoration, logout, and post-logout redirect` (**SKIPPED**)
- Authenticated business workflow (create customer/supplier, create item, record purchase/sale/partial payment, verify inventory/balances/reports, delete test transaction & verify financial reversals) (**BLOCKED**)

---

## 3. How to Unblock & Run
Set `E2E_EMAIL` and `E2E_PASSWORD` for a dedicated test account and run:
```powershell
cd frontend
$env:E2E_EMAIL="<test-email>"
$env:E2E_PASSWORD="<test-password>"
npx playwright test
```
