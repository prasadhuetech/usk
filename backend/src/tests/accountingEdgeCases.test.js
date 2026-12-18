import test from "node:test";
import assert from "node:assert/strict";
import { getPartyBalanceImpact } from "../utils/partyAccounting.js";
import { resolveCashEntryDirection, isCancelledStatus } from "../utils/cashTransactionTypes.js";
import { round2Exact, addMoney, subMoney, mulMoney, calcGstLineExact } from "../utils/moneyDecimal.js";

test("Exact decimal arithmetic eliminates IEEE-754 errors (0.10+0.20, 19.99*2.5)", () => {
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(mulMoney(19.99, 2.5), 49.98);
  assert.equal(round2Exact("10.005"), 10.01);
  assert.equal(subMoney(118, 50), 68);
});

test("Exact GST exclusive & inclusive line calculations", () => {
  const excl = calcGstLineExact({ qty: 5, rate: 20, taxRate: 18, inclusive: false });
  assert.deepEqual(excl, { gross: 100, discount: 0, taxable: 100, gst: 18, total: 118 });

  const incl = calcGstLineExact({ qty: 1, rate: 118, taxRate: 18, inclusive: true });
  assert.deepEqual(incl, { gross: 118, discount: 0, taxable: 100, gst: 18, total: 118 });
});

test("Fractional quantities, discount, and partial payment reconciliation with exact decimal", () => {
  const line = calcGstLineExact({ qty: 2.5, rate: 19.99, discountPct: 10, taxRate: 5, inclusive: false });
  assert.equal(line.gross, 49.98);
  assert.equal(line.discount, 5);
  assert.equal(line.taxable, 44.98);
  assert.equal(line.gst, 2.25);
  assert.equal(line.total, 47.23);
  const paid = 20;
  const balance = subMoney(line.total, paid);
  assert.equal(addMoney(paid, balance), line.total);
});

test("Credit Note, Debit Note, Sale, Purchase, and Cancelled party balance impacts", () => {
  assert.equal(getPartyBalanceImpact("sale", 68, 50, 118), 68);
  assert.equal(getPartyBalanceImpact("purchase", 200, 0, 200), -200);
  assert.equal(getPartyBalanceImpact("credit_note", 50, 0, 50), -50);
  assert.equal(getPartyBalanceImpact("debit_note", 50, 0, 50), 50);
  assert.equal(resolveCashEntryDirection("credit note"), "out");
  assert.equal(resolveCashEntryDirection("debit note"), "in");
  assert.equal(isCancelledStatus("Cancelled", "Completed"), true);
});
