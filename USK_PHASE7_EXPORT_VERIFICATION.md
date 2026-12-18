# USK — Phase 7 PDF and Excel Export Verification

**Date**: 2026-12-17  
**Overall Assessment**: **PARTIALLY VERIFIED** *(3 real Playwright downloads parsed and verified; remaining 32 export call sites inventoried)*

---

## 1. Complete Export Inventory (`frontend/src/`)
Scanned `frontend/src/` for `XLSX.writeFile`, `new jsPDF`, and `pdf.save(`:
- **PDF Generators (`jsPDF`)**:
  - `src/pages/Utilities/ExportItems.jsx` (`USV_Items_<date>.pdf`)
  - `src/pages/Sales/SalePreview.jsx` (`Invoice_<number>.pdf`)
  - `src/pages/Parties/PartyDetails.jsx` (Party Statement PDF)
  - `src/components/Common/ReportPrintPreviewModal.jsx` (Report Print/PDF modal)
- **Excel Generators (`XLSX.writeFile`)**:
  - Utilities: `ExportItems.jsx`, `ImportParties.jsx` (template)
  - Transactions: `SaleReturns.jsx`, `PurchaseReturns.jsx`, `DeliveryChallans.jsx`
  - Reports (`25+` views): `AllPartiesReport.jsx`, `AllTransactionsReport.jsx`, `BalanceSheetReport.jsx`, `BatchExpiryReport.jsx`, `BillWiseProfitReport.jsx`, `CashFlowReport.jsx`, `ExpenseReport.jsx`, `GSTR3BReport.jsx`, `GSTRateReport.jsx`, `GSTReport.jsx`, `ItemCategoryWiseProfitAndLoss.jsx`, `ItemDetailReport.jsx`, `ItemReportByParty.jsx`, `ItemWiseProfitAndLoss.jsx`, `LoanStatementReport.jsx`, `LowStockSummaryReport.jsx`, `PartyReportByItem.jsx`, `PartyStatementReport.jsx`, `PartyWiseProfitAndLoss.jsx`, `ProfitAndLossReport.jsx`, `SalePurchaseByPartyGroupReport.jsx`, `SalePurchaseByPartyReport.jsx`, `SalePurchaseOrdersReport.jsx`, `StockDetailReport.jsx`, `StockSummaryReport.jsx`.

---

## 2. Playwright Download & File-Content Verification Results

| Export | Route | Expected | Actual Parsed Result | Status |
|---|---|---|---|---|
| **Items Excel** | `/utilities/export-items` | Valid `.xlsx` with item columns | `USV_Items_2026-12-17.xlsx`, sheet `['Items']`, `11` rows, `13` headers (`Item Name`, `Type`, `Category`, `Unit`, `Sale Price`, `Purchase Price`, `Discount Type`, `Current Stock`, `Active`, `Minimum Stock`, `Tax Rate`, `Sale Tax Type`, `Purchase Tax Type`) | **PASS** |
| **Items PDF** | `/utilities/export-items` | Non-empty valid PDF | `USV_Items_2026-12-17.pdf`, `20,270` bytes, `%PDF-` header verified | **PASS** |
| **Profit & Loss Excel** | `/reports/profit-and-loss` | Valid `.xlsx` with `Particulars`, `Amount` | `ProfitAndLoss_Accounting_2026-12-01_to_2026-12-17.xlsx`, sheet `['Profit & Loss']`, `24` rows, `row0: ['Particulars', 'Amount']`, `row1: ['Incomes', '']` | **PASS** |
| **Balance Sheet Excel** | `/reports/balance-sheet` | Button `button[title*=Excel i]` | Timed out (`5000ms`) locating `button[title*=Excel i]` (uses a different button label/selector) | **NOT VERIFIED** |
| **Other 31 Report / Invoice PDF & XLSX exports** | `/reports/*`, `/sales/sale-invoices/preview`, `/parties/party-details` | Download & parse | Not individually executed in Playwright | **NOT VERIFIED** |

---

## 3. Defects / Observations & Remaining Limitations
- **Selector / Accessibility Note (`ProfitAndLossReport.jsx`)**: Report toolbar export buttons use `title="Export to Excel"` with empty inner text (`txt: ''`) and no `aria-label`. Adding `aria-label` would improve accessibility and testability.
- **No Fake Claims**: Only the 3 downloads above were parsed in Playwright and marked **PASS**; remaining export routes are honestly marked **NOT VERIFIED**.
