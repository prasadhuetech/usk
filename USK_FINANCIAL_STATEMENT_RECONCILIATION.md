# USK — Financial Statement Reconciliation

## 1. Verified Reconciliations
- **Purchase & Sale E2E (`usk-real-operations.spec.js`)**: Purchase `₹200` (`20 @ ₹10`), Sale `₹118` (`5 @ ₹20 + 18% GST`), Partial Payment `₹50`, Outstanding `₹68`, Stock `0 → 20 → 15 → 20 → 0` (**Verified**).
- **Party Balances (`accountingIntegrity.test.js`)**: `calculatePartyBalances` reconciles opening balance + invoice outstandings - payments, excluding `Cancelled` invoices (**Verified**).
- **Bank Accounts (`bankAccountsRouter.test.js`)**: `17/17` pass — atomic `money-in`/`money-out`, cash-to-bank transfer cash leg, and `DELETE` 200 reversal (**Verified**).
- **Cash Ledger (`cashReconciliationAndRestore.test.js`)**: `4/4` pass — signed cash directions (`credit note` → `out`, `debit note` → `in`) and idempotent sync (**Verified**).

## 2. Open Business-Rule Notes
- **Profit & Loss COGS / Opening & Closing Stock**: As noted in the UI limitations banner, P&L relies on historical transaction cost snapshots; lines missing historical unit cost or dated valuation snapshots are flagged rather than fabricated.
- **Assessment**: **Verified with limitations**.
