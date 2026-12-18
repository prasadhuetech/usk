# USK — Login Auth and E2E Fix Report

**Date**: 2026-12-16  
**Status**: **PASS** (Unauthenticated `/login` and `/dashboard` redirect: **0** 401 errors; Authenticated E2E workflow: **SKIPPED** pending `E2E_EMAIL`/`E2E_PASSWORD` env vars)

---

## 1. Root Cause Analysis

Visiting `/login` in an unauthenticated browser previously triggered **17 unique protected API endpoints** (33 total `401 Unauthorized` responses under React `StrictMode` double-invocation):

1. `GET /api/parties?limit=all`
2. `GET /api/items?limit=all`
3. `GET /api/transactions?page=1&limit=1000`
4. `GET /api/service-reminders?limit=all`
5. `GET /api/bank-accounts`
6. `GET /api/bank-accounts/transactions`
7. `GET /api/settings`
8. `GET /api/settings/company-profile`
9. `GET /api/cash-bank/cash-in-hand`
10. `GET /api/cash-bank/cheques`
11. `GET /api/cash-bank/loan-accounts`
12. `GET /api/units`
13. `GET /api/units/conversions`
14. `GET /api/inventory-adjustments`
15. `GET /api/expense-categories`
16. `GET /api/expense-items`
17. `POST /api/audit-trail`

**Initiating Files & Root Cause:**
- `frontend/src/main.jsx` (line 10): Unconditionally called `syncAllFromDatabase().catch(() => {})` and `checkAndRunAutoBackup()` at module load time before checking whether `usk_auth_token` existed in `localStorage`.
- `frontend/src/services/databaseRepository.js` (lines 1545–1557): Unconditionally scheduled `syncAllFromDatabase()` on client boot (`setTimeout(..., 10)`) and on `window` `focus` events without checking for `usk_auth_token`.

---

## 2. Fixes Implemented

- **`frontend/src/main.jsx`**: Gated `syncAllFromDatabase()` and `checkAndRunAutoBackup()` behind `Boolean(window.localStorage.getItem("usk_auth_token"))`.
- **`frontend/src/services/databaseRepository.js`**: Gated both the boot-time `setTimeout` hydration and the `window` `focus` re-sync listener behind `hasAuthToken()` (`Boolean(window.localStorage?.getItem?.("usk_auth_token"))`).
- **`frontend/e2e/usk-e2e.spec.js`**: Added assertions for zero `401` responses and zero console errors on `/login`, unauthenticated `/dashboard` redirect to `/login`, and an env-var-gated (`E2E_EMAIL`, `E2E_PASSWORD`) authenticated login test.

---

## 3. Verification Results

| Check | Result | Notes |
|---|---|---|
| Playwright `/login` 401 diagnostic | **PASS** | `401 count: 0` (down from 33) |
| `npx playwright test` (3 tests) | **2 PASS, 1 SKIPPED** | `/login` clean; `/dashboard` redirects to `/login` with 0 401s; authenticated test skipped without `E2E_EMAIL`/`E2E_PASSWORD` |
| `node --test src/services/databaseBackupRestore.test.js` | **7 PASS, 0 FAIL** | All repository sync and backup/restore unit tests pass |

---

## 4. Remaining Blockers
- To execute the authenticated E2E workflow test (`Authenticated login, dashboard load, and logout`), run:
  ```powershell
  $env:E2E_EMAIL="<test-email>"; $env:E2E_PASSWORD="<test-password>"; npx playwright test
  ```
