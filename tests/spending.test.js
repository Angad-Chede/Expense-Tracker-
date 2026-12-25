import test from "node:test";
import assert from "node:assert/strict";
import { spending, move, periodLabel } from "../src/utils/spending.js";

const today = "2024-03-01";
const payment = (date, amount) => ({ date, amount, name: "Cafe", category: "Food" });
const rows = [
  payment("2023-12-31", 500), payment("2024-01-01", 40),
  payment("2024-02-01", 100), payment("2024-02-29", 0.1),
  payment(today, 0.1), payment(today, 0.2), payment("2024-03-02", 99),
  { ...payment(today, 1000), income: true },
];

test("daily total excludes the previous six days but shows them in the chart", () => {
  const d = spending(rows, today, "Daily", today);
  assert.equal(d.spent, 0.3);
  assert.equal(d.payees[0].amount, 0.3);
  assert.equal(d.count, 2);
  assert.deepEqual(d.bars.map(b => b.amount), [0, 0, 0, 0, 0, 0.1, 0.3]);
});

test("month lengths and navigation handle leap days and year boundaries", () => {
  const m = spending(rows, "2024-02-29", "Monthly", today);
  assert.equal(m.spent, 100.1);
  assert.equal(m.bars.length, 29);
  assert.equal(m.bars.at(-1).amount, 0.1);
  assert.equal(move("2024-01-31", "Monthly", 1), "2024-02-01");
  assert.equal(move("2024-02-29", "Yearly", -1), "2023-01-01");
  assert.equal(move("2024-01-01", "Daily", -1), "2023-12-31");
  assert.equal(periodLabel("2024-02-29", "Monthly"), "February 2024");
});

test("yearly graph reconciles to outgoing payments up to today without future or prior-year amounts", () => {
  const y = spending(rows, today, "Yearly", today);
  assert.equal(y.spent, 140.4);
  assert.deepEqual(y.bars.map(b => b.amount), [40,100.1,0.3,...Array(9).fill(0)]);
  assert.equal(y.categories[0].amount, y.spent);
  assert.equal(spending([], today, "Yearly", today).spent, 0);
});
