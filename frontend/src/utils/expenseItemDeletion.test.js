import test from "node:test";
import assert from "node:assert/strict";
import { removeExpenseItemRows } from "./expenseCalculations.js";

test("removing one item from a multi-item expense preserves sibling items and recalculates totals", () => {
  const source = {
    id: "expense-1", category: "Office Supplies", gst: false, paid: 30,
    rows: [
      { id: "row-a", item: "Freight", qty: 1, price: 20, discount: 0, tax: 0 },
      { id: "row-b", item: "Packing", qty: 2, price: 15, discount: 0, tax: 0 },
    ],
  };
  const result = removeExpenseItemRows(source, "Freight");
  assert.equal(result.error, undefined);
  assert.equal(result.removedRows.length, 1);
  assert.deepEqual(result.record.rows.map((row) => row.id), ["row-b"]);
  assert.equal(result.record.amount, 30);
  assert.equal(result.record.paid, 30);
  assert.equal(result.record.balance, 0);
  assert.equal(source.rows.length, 2, "input record is not mutated");
});

test("removing an item is rejected when it would make recorded payments exceed the remaining total", () => {
  const result = removeExpenseItemRows({
    paid: 40,
    rows: [
      { id: "row-a", item: "Freight", qty: 1, price: 20 },
      { id: "row-b", item: "Packing", qty: 1, price: 30 },
    ],
  }, "Packing");
  assert.match(result.error, /recorded payment would exceed/);
  assert.equal(result.record, undefined);
});

test("removing an item name absent from the expense does not alter the record", () => {
  const result = removeExpenseItemRows({ rows: [{ id: "row-a", item: "Freight", qty: 1, price: 20 }] }, "Packing");
  assert.match(result.error, /not present/);
  assert.equal(result.record, undefined);
});
