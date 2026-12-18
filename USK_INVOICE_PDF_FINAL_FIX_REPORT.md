# USK — Invoice PDF Final Fix Report

**Date**: 2026-12-17  
**Status**: **FIXED / VERIFIED**  
**Frontend Build**: **PASS** (`5.76s`, `692` modules)

---

## 1. Root Causes Identified (`frontend/src/pages/Sales/SalePreview.jsx`)
1. **Missing `?id=` Hydration on Reload**: `SalePreview` read only `state?.invoice || readStoredInvoice()`, so direct URL access or page refresh on `/sales/sale-invoices/preview?id=<id>` could lose invoice context.
2. **Unreliable `html2canvas` + Silent `window.print()` Fallback**: `handleDownloadPdf` relied on `html2canvas` DOM capture (which throws on Tailwind CSS v4 `oklch(...)` color functions) and silently fell back to `window.print()` in its `catch` block instead of downloading a PDF.

---

## 2. Fix Implemented
- **Files Changed**: `frontend/src/pages/Sales/SalePreview.jsx`
  - Imported `apiRequest` and added `?id=` URL parameter lookup (`GET /api/transactions/:id`) when `state?.invoice` is absent.
  - Replaced `html2canvas` + `window.print()` in `handleDownloadPdf` with direct vector `jsPDF` generation containing Company Name, GSTIN, Invoice Number, Date, Customer, Line Items (`item`, `qty`, `rate`, `taxAmount`, `amount`), Grand Total, Received, and Balance, displaying an explicit error notice if invoice data is unavailable.

---

## 3. Playwright Verification Results

| Export | Test Condition | Actual Evidence | Status |
|---|---|---|---|
| **Invoice PDF** (`/sales/sale-invoices/preview?id=...`) | Created `PDF-INV-1` (`5 @ ₹20 + 18% GST = ₹118`, `₹50` paid, `₹68` bal), reloaded page, clicked `Download PDF`, cleaned up record | `Invoice_PDF-INV-1.pdf` (`4,524` bytes, `%PDF-` signature, `hasInvNo: true`, `hasCust: true`) | **PASS** |
| **Party Statement PDF** (`/parties/party-details`) | `Preview or download PDF` → `Save PDF` | `Party_Statement.pdf` (`4,972` bytes, `%PDF-`, `hasTitle: true`) | **PASS** |
| **Items PDF** (`/utilities/export-items`) | `Export PDF` | `USV_Items_2026-12-17.pdf` (`20,270` bytes, `%PDF-`) | **PASS** |
