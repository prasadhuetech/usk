# USK — Return Validation Report

**Issue Status**: **FIXED / VERIFIED**

## 1. Server-Side Linked Return Quantity Enforcement (`backend/src/routes/transactionsRouter.js`)
- Inside `saveTransactionHandler` (`conn.beginTransaction()`), when `transactionType` is a sale return (`credit_note`, `sale_return`) or purchase return (`debit_note`, `purchase_return`) and a parent invoice/bill reference (`linkedInvoiceId`, `invoiceId`, `billId`, `poNumber`, or `additional_fields.invoiceId`/`billId`) is present:
  1. Locks parent row with `SELECT ... FROM transactions WHERE business_id = ? AND (id = ? OR document_number = ?) LIMIT 1 FOR UPDATE`.
  2. Returns `404` if parent not found for this business; returns `400` if parent transaction type is incompatible.
  3. Computes `origQty - prevReturnedQty` across all non-cancelled sibling returns (`t.id <> id`, so edits do not double-count).
  4. Rejects over-returns with HTTP `400` (`Return quantity (...) exceeds remaining returnable quantity (...).`) and rolls back cleanly.
  5. Standalone unlinked `credit_note`/`debit_note` adjustments remain permitted as explicit accounting adjustments.
