# USK — Inventory Integration Report

| Feature | Classification | Evidence |
|---|---|---|
| Item Creation via `/items` UI | **VERIFIED END TO END** | `usk-real-operations.spec.js` (`PASS`) |
| Purchase `+20`, Sale `-5`, Sale Delete `+5`, Purchase Delete `-20` | **VERIFIED END TO END** | `usk-real-operations.spec.js` (`PASS`) |
| Inventory Adjustment (`+5`) | **VERIFIED AT API LEVEL** | `stockAfterDN: 5` → `stockAfterAdj: 10` |
| Unit Conversions & POS Draft Lifecycle | **VERIFIED AT UNIT LEVEL / API** | Cross-tenant `pos/drafts` & `units` `404` verified; POS DB suite skipped without `'test'` DB_NAME |
| P&L COGS & Missing Cost Snapshots | **PARTIALLY VERIFIED** | Explicitly flags missing historical unit costs rather than fabricating |
