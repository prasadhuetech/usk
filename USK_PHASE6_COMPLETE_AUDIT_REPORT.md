# USK — Phase 6 Complete Audit Report

**Date**: 2026-12-17  
**Overall Assessment**: **VERIFIED WITH LIMITATIONS**  
**Scope**: Local application-quality audit (Financial Reconciliation, Exports, Backup/Restore, UI Workflows, Responsiveness, and Regression).

---

## 1. Financial Statement Reconciliation
| Test Case | Level | Expected | Actual | Status |
|---|---|---|---|---|
| Exact decimal arithmetic (`0.10+0.20`, `19.99*2.5`, GST excl/incl) | UNIT | `0.30`, `49.98`, `118.00` | `accountingEdgeCases.test.js` (`4/4`) | **PASS** |
| Purchase (`20 @ ₹10`), Sale (`5 @ ₹20 + 18% GST`, `₹50` paid, `₹68` bal), Reversals | E2E | Stock `0 → 20 → 15 → 20 → 0` | `usk-real-operations.spec.js` (`22.2s`) | **PASS** |
| Multi-module lifecycle (`Estimate/SO/PO = 0`, `Purchase +10`, `Sale -5`, `CN +2`, `DN -2`, `Adj +5`, `Loan 5000 → 4000`) | API | Exact balances & stock parity | `P4_RESULTS` verified & cleaned | **PASS** |
| Concurrent linked returns (`10 - 6 = 4` rem, two simultaneous `qty=3`) | API | Combined `<= 10`, one rejected | `200` + `409` (`TOTAL_RETURNED_QTY: 9`) | **PASS** |
| Bank accounts (`money-in`/`money-out`, cash-to-bank, `PUT` 409, `DELETE` 200) | UNIT | Atomic balance & reversal | `bankAccountsRouter.test.js` (`17/17`) | **PASS** |
| Party balances & P&L fallback guards | UNIT | Excludes cancelled, no fake COGS | `accountingIntegrity.test.js` (`7/7`) | **PASS** |
| GST report calculations | UNIT/INT | Accurate CGST/SGST/IGST & notes | `18/18` verified in prior sweep | **PASS** |

---

## 2. PDF and Excel (XLSX) Export Verification
| Test Case | Level | Expected | Actual | Status |
|---|---|---|---|---|
| Vite `docs` bundle (`jspdf` + `xlsx`) | BUILD | Clean bundle build | `docs-DV18x23A.js` (`822.75 kB`, `5.65s`) | **PASS** |
| Playwright XLSX download & cell-content parse on `/reports/sale` & `/parties/party-details` | E2E | Download `.xlsx` & parse rows | Timed out (`5000ms`) locating `Excel|XLS` button on empty/unselected state | **NOT VERIFIED** |
| Playwright PDF export content parse | E2E | Download & parse PDF text | Not executed in Playwright | **NOT VERIFIED** |

---

## 3. Backup and Restore Integrity
| Test Case | Level | Expected | Actual | Status |
|---|---|---|---|---|
| Separate-schema MySQL restore (`vyapaar_restore_test`) | DB | `37/37` tables, exact row parity | `37/37` tables matched (`parties: 188`, `inventory_items: 124`, `transactions: 215`) | **PASS** |
| Relational schema & zero-JSON check (`databaseEndpoints.test.js`) | DB/INT | `11/11` subtests pass | `11/11` pass (`6.29s`) | **PASS** |
| Repository sync & `.usv` backup error handling (`databaseBackupRestore.test.js`) | UNIT | `7/7` subtests pass | `7/7` pass | **PASS** |

---

## 4. Full UI Workflow Verification (`8/8` Playwright E2E)
Command: `cd frontend; node node_modules/@playwright/test/cli.js test --config=playwright.config.js` → **8 PASS, 0 FAIL, 0 SKIPPED** (`1.2m`):
- `usk-e2e.spec.js` (`4/4` **PASS**): `/login` `0` 401s, `/dashboard` unauthenticated redirect, invalid token rejection, authenticated login/reload/logout.
- `usk-business-workflow.spec.js` (`2/2` **PASS**): Navigation across Parties, Items, Purchase, Sales, P&L, Reports (`0` 500s) + forged `x-business-id` rejection.
- `usk-real-operations.spec.js` (`2/2` **PASS**): UI Supplier/Customer/Item creation, Purchase (`20 @ ₹10`), Sale (`5 @ ₹20 + 18% GST`, `₹50` paid), Reports, Sale & Purchase reversals, direct Business B `GET`/`PUT`/`DELETE` isolation.
- **Blocked**: Meta WhatsApp live send (`3` tests **BLOCKED** without live Meta API credentials).

---

## 5. Mobile & Responsiveness Testing
Tested via Playwright across `/dashboard`, `/parties/party-details`, `/items`, `/sales/sale-invoices`, and `/reports/profit-and-loss`:
- **`390×844` (Mobile)**: `NO_OVERFLOW` (`scrollWidth <= innerWidth + 2`), `0` console errors — **PASS**
- **`768×1024` (Tablet)**: `NO_OVERFLOW` — **PASS**
- **`1366×768` (Desktop)**: `NO_OVERFLOW` — **PASS**

---

## 6. Defect Priority Register & Final Assessment
- **P0 / P1 Defects**: All discovered P0/P1 defects (cross-tenant `ON DUPLICATE KEY UPDATE` across 10 routers, `/login` 401 burst, prod CORS defaults, linked return over-return & deadlock handling, IEEE-754 half-paise arithmetic) are **FIXED & VERIFIED**.
- **Remaining P2/Blocked Items**:
  - `INT-01` (**BLOCKED**): 3 Meta WhatsApp integration tests require live Meta API credentials.
  - `EXP-01` (**NOT VERIFIED**): Automated Playwright binary parsing of downloaded `.xlsx`/`.pdf` exports requires selecting a populated party/report row and targeting the icon button.
- **Final Recommendation**: **VERIFIED WITH LIMITATIONS**.
