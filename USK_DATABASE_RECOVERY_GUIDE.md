# USK — Database & Recovery Guide

## 1. Schema Initialization & Privileges
On startup, `backend/src/index.js` runs `initializeDatabaseSchema()` and `seedDefaultHsnCodes()` against `DB_NAME` (37 normalized relational tables).
- Run initial schema creation/migrations with a dedicated migration account (`CREATE`, `ALTER`, `INDEX`), and run the production Express service with a least-privilege MySQL user (`SELECT`, `INSERT`, `UPDATE`, `DELETE` on `<DB_NAME>.*`) — never `root`.

## 2. Backup Procedure
```powershell
mysqldump -h <DB_HOST> -P <DB_PORT> -u <DB_USER> -p --single-transaction --routines --triggers --events <DB_NAME> > usk_backup_$(Get-Date -Format yyyyMMdd_HHmmss).sql
```
- Store `.sql` and `.usv` backup files outside the web root with restricted filesystem permissions.

## 3. Safe Restoration into an Isolated Schema
**Never overwrite an existing live/development schema by default.** Always verify the target schema name first and restore into a new isolated schema:
```sql
-- 1. Verify existing schemas before creating a new restore target
SHOW DATABASES;
-- 2. Create a fresh non-existing target schema (fails safely if it already exists)
CREATE DATABASE vyapaar_restore_test;
```
```powershell
mysql -h <DB_HOST> -P <DB_PORT> -u <DB_USER> -p vyapaar_restore_test < usk_backup_YYYYMMDD_HHmmss.sql
```

## 4. Post-Restore Validation Checklist
1. **Schema & Objects**: Verify all **37** tables, indexes, constraints, views, triggers, and routines exist (`SHOW TABLES`, `SHOW INDEX`, `SHOW TRIGGERS`, `SHOW PROCEDURE STATUS`).
2. **Row-Count Parity**: Compare row counts for `businesses`, `users`, `parties`, `inventory_items`, `transactions`, `transaction_items`, `bank_accounts`, `bank_transactions`, `cash_in_hand`, `cheques`, and `loan_accounts`.
3. **Financial & Tenant Spot-Check**: Compare representative `total_amount`, `paid_amount`, `balance_amount`, `current_stock`, `current_balance`, and `business_id` associations against pre-backup snapshots.
4. **Safe Cleanup**: Drop only the temporary test schema (`DROP DATABASE vyapaar_restore_test;`) after verification completes.
