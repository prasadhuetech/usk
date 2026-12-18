# USK — Transaction Safety Audit

## 1. Verified Concurrency & ACID Locking (`backend/src/routes/transactionsRouter.js`)
- `saveTransactionHandler` wraps multi-table writes (`transactions`, `transaction_items`, `inventory_items`, `item_batches`, `parties`, `bank_transactions`, `cash_in_hand`, `cheques`) inside `await conn.beginTransaction()` → `await conn.commit()` with `await conn.rollback()` in `catch`.
- Row-level pessimistic locks (`FOR UPDATE`) verified at:
  - `transactions` (`WHERE business_id = ? AND id = ? FOR UPDATE`) on edit & delete.
  - `inventory_items` (`WHERE business_id = ? AND id = ? FOR UPDATE`) on stock deduction.
  - `item_batches` (`FOR UPDATE`) on batch stock deduction/reversal.
  - `bank_transactions` (`FOR UPDATE`) on edit/delete reversal.
- **Idempotent Repeated Deletion**: Verified in `usk-real-operations.spec.js` — repeated `DELETE /api/transactions/:id` leaves `current_stock = 0` without double reversal (**Verified**).
- **Bank DB Error Rollback**: Verified in `bankAccountsRouter.test.js` #15 (**Verified**).

## 2. Assessment
- **Verified** for ACID transaction boundaries, `FOR UPDATE` locking, and repeated deletion idempotency.
