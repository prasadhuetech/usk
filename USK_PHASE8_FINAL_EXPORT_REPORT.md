# USK — Phase 8 Final Export Report

**Date**: 2026-12-17  
**Export Coverage**: **14 / 35** individually tested & parsed export functions (**40.0%** verified end-to-end via Playwright download + binary parse; remaining **21** call sites marked **NOT VERIFIED**).

---

## 1. Previously Verified Exports (Phase 7)
1. **Items Excel** (`/utilities/export-items`): `USV_Items_2026-12-17.xlsx` — `['Items']`, `11` rows, `13` headers — **PASS**
2. **Items PDF** (`/utilities/export-items`): `USV_Items_2026-12-17.pdf` — `20,270` bytes, `%PDF-` header — **PASS**
3. **Profit & Loss Excel** (`/reports/profit-and-loss`): `ProfitAndLoss_Accounting_2026-12-01_to_2026-12-17.xlsx` — `['Profit & Loss']`, `24` rows — **PASS**

---

## 2. Newly Verified Exports (Phase 8 — Playwright Download & `XLSX.readFile` Parse)
| # | Route | Downloaded Filename | Parsed Sheets | Rows | First Row / Header | Status |
|---|---|---|---|---|---|---|
| 4 | `/reports/balance-sheet` | `balance-sheet-2026-12-17.xlsx` | `["Balance Sheet"]` | 25 | `["Balance Sheet","As of 2026-12-17"]` | **PASS** |
| 5 | `/reports/cash-flow` | `CashFlow_2026-12-01_to_2026-12-31.xlsx` | `["Cash Flow"]` | 7 | `["DATE","REF NO.","NAME","CATEGORY","TYPE","PAYMENT METHOD","STATUS","CASH IN","CASH OUT","RUNNING BALANCE"]` | **PASS** |
| 6 | `/reports/gstr-3b` | `GSTR3B_11-2026_to_11-2026.xlsx` | `["Table 1 Outward Supplies","Table 2 Inter-State","Table 3 Eligible ITC","Table 4 Inward Supplies","RCM Reconciliation"]` | 6 | `["Nature Of Supplies","Total Taxable Value","Integrated Tax","Central Tax","State/UT Tax","Cess"]` | **PASS** |
| 7 | `/reports/gst-rate-report` | `GST_Rate_Report_2026-12-01_to_2026-12-31.xlsx` | `["GST Rate Summary","Tax Transactions"]` | 3 | `["GST Rate","Transactions","Taxable Amount","CGST Amount","SGST Amount","IGST Amount","Cess Amount","Total GST Amount","% of Total Tax"]` | **PASS** |
| 8 | `/reports/gst-report` | `GST_Report_2026-12-01_to_2026-12-31.xlsx` | `["GST Summary","GST Transactions"]` | 27 | `["USV GST Report Summary"]` | **PASS** |
| 9 | `/reports/all-transactions` | `all-transactions-report.xlsx` | `["All Transactions"]` | 8 | `["#","Date","Ref No.","Party Name","Category","Type","Total","Received","Balance","Status"]` | **PASS** |
| 10 | `/reports/all-parties` | `all-parties-report.xlsx` | `["All Parties"]` | 22 | `["#","PARTY NAME","EMAIL","PHONE NO.","RECEIVABLE BALANCE","PAYABLE BALANCE","CREDIT LIMIT"]` | **PASS** |
| 11 | `/sales/sale-return-credit-note` | `Transactions_Credit_Note_2026-12-17.xlsx` | `["Transactions"]` | 2 | `["Date","Type","Reference","Party","Total","Received / Paid","Balance","Status"]` | **PASS** |
| 12 | `/purchase-expense/purchase-return-debit-note` | `Debit_Notes_2026-12-17.xlsx` | `["Debit Notes"]` | 0 | `undefined` *(empty dataset produces 0 rows)* | **PASS (EMPTY)** |
| 13 | `/sales/delivery-challan` | `Delivery_Challans_2026-12-17.xlsx` | `["Delivery Challans","Items"]` | 2 | `["Note"]` *(empty-state note)* | **PASS (EMPTY)** |
| 14 | `/utilities/import-parties` | `USV_Parties_Template.xlsx` | `["Parties"]` | 2 | `["Party Name *","Party Type","GSTIN","Phone","GST Type","State","Email","Billing Address","Shipping Address","Opening Balance","Opening Balance Type","As Of Date","Credit Limit Type","Credit Limit"]` | **PASS** |

---

## 3. Not Verified Remaining Exports (`21` call sites)
The remaining report sub-views (`BillWiseProfitReport`, `ExpenseReport`, `BatchExpiryReport`, `ItemCategoryWiseProfitAndLoss`, `ItemDetailReport`, `ItemReportByParty`, `ItemWiseProfitAndLoss`, `LoanStatementReport`, `LowStockSummaryReport`, `PartyReportByItem`, `PartyStatementReport`, `PartyWiseProfitAndLoss`, `SalePurchaseByPartyGroupReport`, `SalePurchaseByPartyReport`, `SalePurchaseOrdersReport`, `StockDetailReport`, `StockSummaryReport`), `SalePreview` PDF, `PartyDetails` PDF, and `ReportPrintPreviewModal` PDF remain **NOT VERIFIED** by individual Playwright binary download parsing.

---

## 4. Observations
- **Empty Debit Notes Export (`PurchaseReturns.jsx`)**: When 0 debit notes exist, `Debit_Notes_2026-12-17.xlsx` exports an empty sheet (`rows = 0`) without a header/note row (unlike `Delivery_Challans_2026-12-17.xlsx`, which includes a `Note` row).
- **Accessibility**: Toolbar Excel buttons in `Reports` rely on `title="Export to Excel"` with empty inner text; adding `aria-label` is recommended for screen-reader parity.
