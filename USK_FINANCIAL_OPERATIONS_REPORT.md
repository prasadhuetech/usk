# USK — Financial Operations Report

| Operation | Classification | Evidence |
|---|---|---|
| Bank Account creation & `money-in` / `money-out` | **VERIFIED AT API LEVEL / UNIT** | `bankAccountsRouter.test.js` (`17/17` PASS) + `P4 Bank` (`openingBalance: 1000` + `500` deposit) |
| Cash-to-Bank transfer (matching cash-out leg) | **VERIFIED AT UNIT LEVEL** | `bankAccountsRouter.test.js` #6a (`PASS`) |
| Cash-in-Hand sync & cancellation exclusion | **VERIFIED AT UNIT LEVEL** | `cashReconciliationAndRestore.test.js` (`4/4` PASS) |
| Loan Account (`₹5,000`) & Principal Repayment (`₹1,000` principal + `₹200` interest) | **VERIFIED AT API LEVEL** | `loan_accounts.current_balance = 4000` in MySQL |
| Cross-Tenant Upsert Rejection (`cash-in-hand`, `cheques`, `loan-accounts`) | **VERIFIED AT API LEVEL** | `404` returned against Business B IDs |
