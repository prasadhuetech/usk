# USK — Final PDF Verification Report

**Date**: 2026-12-17  
**Build Status**: **PASS** (`npm run build` — `692` modules, `5.35s`)

---

## 1. PDF Verification Results

| Export | Route & Mechanism | Expected | Actual Result | Status |
|---|---|---|---|---|
| **Party Statement PDF** | `/parties/party-details` (`Preview or download PDF` → `Save PDF`, `jsPDF` vector PDF) | Valid downloadable `.pdf` with `%PDF-` header & statement content | Downloaded `Party_Statement.pdf` (`4,972` bytes, `%PDF-` header, `hasTitle: true`) | **PASS** |
| **Items PDF** | `/utilities/export-items` (`Export PDF`, `jsPDF`) | Valid downloadable `.pdf` | Downloaded `USV_Items_2026-12-17.pdf` (`20,270` bytes, `%PDF-` header) | **PASS** |
| **Invoice PDF** | `/sales/sale-invoices/preview` (`handleDownloadPdf` via `html2canvas` + `jsPDF` with `window.print()` fallback) | Downloadable `Invoice_PDF-INV-1.pdf` | `Download PDF` button timed out (`30,000ms`) waiting for `download` event (falls back to `window.print()` on `html2canvas` error or missing router state) | **NOT VERIFIED / FAIL** |

---

## 2. Cleanup & Remaining Limitations
- Cleaned up `PDF-INV-1` test transaction from `e2e_test_biz`.
- **Remaining Limitation**: `SalePreview.jsx` `handleDownloadPdf` relies on `html2canvas` DOM capture (which can throw on modern CSS colors and silently fall back to `window.print()`). Replacing or hardening `html2canvas` with a vector `jsPDF` fallback (matching `PartyDetails.jsx`) is recommended.
