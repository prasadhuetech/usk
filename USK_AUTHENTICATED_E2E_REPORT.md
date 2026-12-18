# USK — Authenticated End-to-End Testing Report

**Date**: 2026-12-16  
**Environment**: `https://ml0q45mm-5173.inc1.devtunnels.ms/` (Vite + Express backend)  
**Playwright Results**: **3 PASS, 0 FAIL, 1 SKIPPED** (`12.8s`)

---

## 1. Test Execution Summary

| Test Case | Status | Notes |
|---|---|---|
| Login page loads without console or 401 network errors | **PASS** | `4.2s`, 0 console errors, 0 `401` responses |
| Unauthenticated access to `/dashboard` redirects to `/login` without 401 errors | **PASS** | `1.4s`, redirected to `/login`, 0 `401` responses |
| Invalid/expired token cannot access protected `/dashboard` | **PASS** | `3.3s`, `usk_auth_token = "invalid.expired.token"` redirected to `/login` |
| Authenticated login, session restoration, logout, and post-logout redirect | **SKIPPED** | `E2E_EMAIL` and `E2E_PASSWORD` environment variables are not set |
| Authenticated business workflow (party, item, purchase, sale, payment, reports, deletion/reversal) | **BLOCKED** | Requires `E2E_EMAIL` and `E2E_PASSWORD` for a dedicated test account |

---

## 2. Files Changed
- `frontend/e2e/usk-e2e.spec.js`: Added invalid/expired token test and env-var-gated authenticated login/session/logout test.
- `USK_AUTHENTICATED_E2E_REPORT.md`: Created this report.

---

## 3. Remaining Blockers
- `E2E_EMAIL` and `E2E_PASSWORD` are not set in the current environment. To run the authenticated login and business workflow tests:
  ```powershell
  $env:E2E_EMAIL="<test-email>"; $env:E2E_PASSWORD="<test-password>"; npx playwright test
  ```
