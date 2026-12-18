// Connects each application page to its route.
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import FeatureRouteGuard from "./components/Navigation/FeatureRouteGuard";
import { AppPasscodeGuard, AppPasscodeProvider } from "./components/Passcode/AppPasscodeGate";
import ComingSoon from "./pages/ComingSoon";
import {
  DataDeletion,
  PrivacyPolicy,
  TermsOfService,
} from "./pages/Legal/LegalPages";
import { ToastContainer } from "./components/Common/Toast";
import AuthPage from "./pages/Auth/AuthPage";
import AuthGuard from "./components/Auth/AuthGuard";

const Settings = lazy(() => import("./pages/Settings/Settings"));
const Reports = lazy(() => import("./pages/Reports/Reports"));
const AllTransactionsReport = lazy(() => import("./pages/Reports/AllTransactionsReport"));
const ProfitAndLossReport = lazy(() => import("./pages/Reports/ProfitAndLossReport"));
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard"));
const ItemsDashboard = lazy(() => import("./pages/Items/ItemsDashboard"));
const USKNetwork = lazy(() => import("./pages/Parties/USKNetwork"));
const PartyDetails = lazy(() => import("./pages/Parties/PartyDetails"));
const WhatsAppConnect = lazy(() => import("./pages/Parties/WhatsAppConnect"));
const AddPurchase = lazy(() => import("./pages/Purchase/AddPurchase"));
const PurchaseBills = lazy(() => import("./pages/Purchase/PurchaseBills"));
const PaymentOut = lazy(() => import("./pages/Purchase/PaymentOut"));
const Expenses = lazy(() => import("./pages/Purchase/Expenses"));
const PurchaseOrders = lazy(() => import("./pages/Purchase/PurchaseOrders"));
const PurchaseReturns = lazy(() => import("./pages/Purchase/PurchaseReturns"));
const BankAccounts = lazy(() => import("./pages/CashBank/BankAccounts"));
const CashInHand = lazy(() => import("./pages/CashBank/CashInHand"));
const Cheques = lazy(() => import("./pages/CashBank/Cheques"));
const LoanAccounts = lazy(() => import("./pages/CashBank/LoanAccounts"));
const AddSale = lazy(() => import("./pages/Sales/AddSale"));
const SalePreview = lazy(() => import("./pages/Sales/SalePreview"));
const SaleInvoices = lazy(() => import("./pages/Sales/SaleInvoices"));
const EstimateQuotation = lazy(() => import("./pages/Sales/EstimateQuotation"));
const ProformaInvoices = lazy(() => import("./pages/Sales/ProformaInvoices"));
const PaymentIn = lazy(() => import("./pages/Sales/PaymentIn"));
const SaleOrders = lazy(() => import("./pages/Sales/SaleOrders"));
const DeliveryChallans = lazy(() => import("./pages/Sales/DeliveryChallans"));
const SaleReturns = lazy(() => import("./pages/Sales/SaleReturns"));
const POS = lazy(() => import("./pages/Sales/POS"));
const BarcodeGenerator = lazy(() => import("./pages/Utilities/BarcodeGenerator"));
const ImportItems = lazy(() => import("./pages/Utilities/ImportItems"));
const ExportItems = lazy(() => import("./pages/Utilities/ExportItems"));
const ExportToTally = lazy(() => import("./pages/Utilities/ExportToTally"));
const ImportParties = lazy(() => import("./pages/Utilities/ImportParties"));
const UpdateItemsInBulk = lazy(() => import("./pages/Utilities/UpdateItemsInBulk"));
const ImportFromTally = lazy(() => import("./pages/Utilities/ImportFromTally"));
const VerifyMyData = lazy(() => import("./pages/Utilities/VerifyMyData"));
const BackupToComputer = lazy(() => import("./pages/SyncShareBackup/BackupToComputer"));
const BackupToDrive = lazy(() => import("./pages/SyncShareBackup/BackupToDrive"));
const RestoreBackup = lazy(() => import("./pages/SyncShareBackup/RestoreBackup"));
const EditProfile = lazy(() => import("./pages/CompanyProfile/EditProfile"));

// Renders the app interface.
function App() {
  return (
    <AppPasscodeProvider>
      <ToastContainer />
      <BrowserRouter>
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading...</div>}>
        <Routes>
        <Route path="/login" element={<AuthPage initialMode="login" />} />
        <Route path="/register" element={<AuthPage initialMode="register" />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/data-deletion" element={<DataDeletion />} />

        <Route path="/" element={<AuthGuard><AppPasscodeGuard><MainLayout /></AppPasscodeGuard></AuthGuard>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="home" element={<Navigate to="/dashboard" replace />} />
          <Route path="company-profile" element={<EditProfile />} />
          <Route path="edit-profile" element={<EditProfile />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="parties" element={<Navigate to="/parties/party-details" replace />} />
          <Route path="sales" element={<Navigate to="/sales/sale-invoices" replace />} />
          <Route path="purchase" element={<Navigate to="/purchase-expense/purchase-bills" replace />} />
          <Route path="purchase-expense" element={<Navigate to="/purchase-expense/purchase-bills" replace />} />
          <Route path="cash-bank" element={<Navigate to="/cash-bank/bank-accounts" replace />} />
          <Route path="sync-share-backup" element={<Navigate to="/sync-share-backup/backup-to-computer" replace />} />
          <Route path="utilities" element={<Navigate to="/utilities/import-items" replace />} />
          <Route path="inventory" element={<Navigate to="/items" replace />} />
          <Route path="cash-bank/bank-accounts" element={<BankAccounts />} />
          <Route path="cash-bank/cash-in-hand" element={<CashInHand />} />
          <Route path="cash-bank/cheques" element={<Cheques />} />
          <Route path="cash-bank/loan-accounts" element={<LoanAccounts />} />
          <Route path="items" element={<ItemsDashboard />} />
          <Route path="parties/party-details" element={<PartyDetails />} />
          <Route path="parties/whatsapp-connect" element={<WhatsAppConnect />} />
          <Route path="parties/business-network" element={<Navigate to="/parties/usk-network" replace />} />
          <Route path="parties/usk-network" element={<USKNetwork />} />

          <Route path="sales/sale-invoices" element={<SaleInvoices />} />
          <Route path="sales/estimate-quotation" element={<FeatureRouteGuard featureKey="enableEstimateQuotation" fallback="/sales/sale-invoices"><EstimateQuotation /></FeatureRouteGuard>} />
          <Route path="sales/proforma-invoice" element={<FeatureRouteGuard featureKey="enableProformaInvoice" fallback="/sales/sale-invoices"><ProformaInvoices /></FeatureRouteGuard>} />
          <Route path="sales/payment-in" element={<PaymentIn />} />
          <Route path="sales/sale-order" element={<FeatureRouteGuard featureKey="enableSalePurchaseOrder" fallback="/sales/sale-invoices"><SaleOrders /></FeatureRouteGuard>} />
          <Route path="sales/delivery-challan" element={<FeatureRouteGuard featureKey="enableDeliveryChallan" fallback="/sales/sale-invoices"><DeliveryChallans /></FeatureRouteGuard>} />
          <Route path="sales/delivery-challan/preview" element={<FeatureRouteGuard featureKey="enableDeliveryChallan" fallback="/sales/sale-invoices"><DeliveryChallans /></FeatureRouteGuard>} />
          <Route path="sales/sale-return-credit-note" element={<SaleReturns />} />
          <Route path="sales/sale-invoices/new" element={<AddSale />} />
          <Route path="sales/sale-invoices/preview" element={<SalePreview />} />
          <Route path="sales/pos" element={<POS />} />
          <Route path="purchase-expense/purchase-bills" element={<PurchaseBills />} />
          <Route
            path="purchase-expense/purchase-bills/new"
            element={<AddPurchase />}
          />
          <Route path="purchase-expense/payment-out" element={<PaymentOut />} />
          <Route path="purchase-expense/expenses" element={<Expenses />} />
          <Route path="purchase-expense/purchase-order" element={<FeatureRouteGuard featureKey="enableSalePurchaseOrder" fallback="/purchase-expense/purchase-bills"><PurchaseOrders /></FeatureRouteGuard>} />
          <Route
            path="purchase-expense/purchase-return-debit-note"
            element={<PurchaseReturns />}
          />
          <Route
            path="utilities/barcode-generator"
            element={<BarcodeGenerator />}
          />
          <Route path="utilities/import-items" element={<ImportItems />} />
          <Route path="utilities/export-items" element={<ExportItems />} />
          <Route path="utilities/export-to-tally" element={<ExportToTally />} />
          <Route path="utilities/import-parties" element={<ImportParties />} />
          {/* Tally imports live with the other Utilities pages. */}
          <Route path="utilities/import-from-tally" element={<ImportFromTally />} />
          <Route path="utilities/verify-my-data" element={<VerifyMyData />} />
          <Route path="utilities/update-items-in-bulk" element={<UpdateItemsInBulk />} />

          <Route path="settings" element={<Settings />} />
          <Route path="sync-share-backup/backup-to-computer" element={<BackupToComputer />} />
          <Route path="sync-share-backup/backup-to-drive" element={<BackupToDrive />} />
          <Route path="sync-share-backup/restore-backup" element={<RestoreBackup />} />
          <Route path="reports" element={<Reports />} />
          <Route path="reports/sale" element={<Reports defaultReport="Sale" />} />
          <Route path="reports/sale-report" element={<Reports defaultReport="Sale" />} />
          <Route path="reports/purchase" element={<Reports defaultReport="Purchase" />} />
          <Route path="reports/purchase-report" element={<Reports defaultReport="Purchase" />} />
          <Route path="reports/all-transactions" element={<Reports defaultReport="All Transactions" />} />
          <Route path="reports/profit-and-loss" element={<Reports defaultReport="Profit And Loss" />} />
          <Route path="reports/bill-wise-profit" element={<Reports defaultReport="Bill Wise Profit" />} />
          <Route path="reports/cash-flow" element={<Reports defaultReport="Cash flow" />} />
          <Route path="reports/balance-sheet" element={<Reports defaultReport="Balance Sheet" />} />
          <Route path="reports/gstr-3b" element={<Reports defaultReport="GSTR 3 B" />} />
          <Route path="reports/all-parties" element={<Reports defaultReport="All parties" />} />
          <Route path="reports/party-statement" element={<Reports defaultReport="Party Statement" />} />
          <Route path="reports/party-report-by-item" element={<Reports defaultReport="Party Report By Item" />} />
          <Route path="reports/party-wise-profit-and-loss" element={<Reports defaultReport="Party Wise Profit And Loss" />} />
          <Route path="reports/batch-expiry" element={<Reports defaultReport="Batch Expiry Report" />} />
          <Route path="reports/sale-purchase-by-party" element={<Reports defaultReport="Sale Purchase By Party" />} />
          <Route path="reports/sale-purchase-by-party-group" element={<Reports defaultReport="Sale Purchase By Party Group" />} />
          <Route path="reports/stock-summary" element={<Reports defaultReport="Stock summary" />} />
          <Route path="reports/item-report-by-party" element={<Reports defaultReport="Item Report By Party" />} />
          <Route path="reports/item-wise-profit-and-loss" element={<Reports defaultReport="Item Wise Profit And Loss" />} />
          <Route path="reports/item-category-wise-profit-and-loss" element={<Reports defaultReport="Item Category Wise Profit And Loss" />} />
            <Route path="reports/low-stock-summary" element={<Reports defaultReport="Low Stock Summary" />} />
            <Route path="reports/stock-detail" element={<Reports defaultReport="Stock Detail" />} />
            <Route path="reports/item-detail" element={<Reports defaultReport="Item Detail" />} />
            <Route path="reports/loan-statement" element={<Reports defaultReport="Loan Statement" />} />
            <Route path="reports/sale-purchase-orders" element={<FeatureRouteGuard featureKey="enableSalePurchaseOrder" fallback="/reports"><Reports defaultReport="Sale/Purchase Orders" /></FeatureRouteGuard>} />
            <Route path="reports/expense" element={<Reports defaultReport="Expense" />} />
            <Route path="reports/expense-category-report" element={<Reports defaultReport="Expense Category Report" />} />
            <Route path="reports/gst-rate-report" element={<Reports defaultReport="GST Rate Report" />} />
            <Route path="reports/gst-report" element={<Reports defaultReport="GST Report" />} />
          <Route path="*" element={<ComingSoon />} />
        </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AppPasscodeProvider>
  );
}

export default App;
