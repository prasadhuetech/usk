# USK — Defect Priority Register

| ID | Severity | Feature / File | Status | Regression Test |
|---|---|---|---|---|
| **SEC-01** | **P0** | Cross-tenant `ON DUPLICATE KEY UPDATE` across `10` routers | **FIXED / VERIFIED** | `usk-real-operations.spec.js` #2 + live 7-endpoint `404` check |
| **AUTH-01** | **P1** | Unauthenticated `/login` `401` burst (`main.jsx`, `databaseRepository.js`) | **FIXED / VERIFIED** | `usk-e2e.spec.js` #1 (`0` 401s) |
| **CORS-01** | **P1** | Dev `localhost`/`devtunnels` CORS defaults in prod (`cors.js`, `index.js`) | **FIXED / VERIFIED** | `cors.test.js` (`3/3` PASS) |
| **ACC-01** | **P1** | Linked return over-return & concurrency (`transactionsRouter.js`) | **FIXED / VERIFIED** | Live concurrent return test (`200` + `409`, total `9 <= 10`) |
| **ACC-02** | **P1** | IEEE-754 half-paise rounding (`moneyDecimal.js`) | **FIXED / VERIFIED** | `accountingEdgeCases.test.js` (`4/4` PASS) |
| **TEST-01** | **P2** | `bankAccountsRouter.test.js` #12 outdated `409` vs `200` delete expectation | **FIXED / VERIFIED** | `bankAccountsRouter.test.js` (`17/17` PASS) |
| **TEST-02** | **P2** | `accountingIntegrity.test.js` stale `server/src/` paths | **FIXED / VERIFIED** | `accountingIntegrity.test.js` (`7/7` PASS) |
| **INT-01** | **P2** | Meta WhatsApp live send (`3` tests) | **BLOCKED** | Requires live Meta API credentials |
| **PERF-01** | **P3** | Large `Reports` (`546 kB`) & `docs` (`822 kB`) chunks | **OPEN (LOW)** | `npm run build` (`5.65s`) |
