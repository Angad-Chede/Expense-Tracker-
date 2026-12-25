import test from "node:test";
import assert from "node:assert/strict";
import { dailyReport, indiaDay, reportDate } from "../src/utils/daily.js";

test("evening report follows India time through midnight and year boundaries", () => {
  assert.equal(reportDate(Date.parse("2026-12-31T15:29:59Z")), "2026-12-30");
  assert.equal(reportDate(Date.parse("2026-12-31T15:30:00Z")), "2026-12-31");
  const midnight = Date.parse("2026-12-31T18:30:00Z");
  assert.equal(indiaDay(midnight), "2027-01-01");
  assert.equal(reportDate(midnight), "2026-12-31");
});

test("groups by payee and category, preserving separate payments and incoming funds", () => {
  const date = "2026-12-24";
  const rows = [
    { name: "City Cafe", date, amount: 65.2, category: "Food & Dining" },
    { name: "City  CAFE", date, amount: 25.1, category: "Food & Dining" },
    { name: "Metro", date, amount: 48, category: "Transport" },
    { name: "Unknown", date, amount: 20, category: "Other" },
    { name: "Salary", date, income: true, amount: 9000, category: "Salary" },
    { name: "Refund", date, income: true, amount: 15.15, category: "Refund" },
    { name: "Metro", date: "2026-12-23", amount: 65, category: "Transport" },
  ];
  const result = dailyReport(rows, date);
  assert.equal(result.rows.length, 6);
  assert.equal(result.count, 4);
  assert.equal(result.spent, 158.3);
  assert.equal(result.received, 9015.15);
  assert.equal(result.merchants.length, 3);
  assert.equal(result.merchants[0].items.length, 2);
  assert.equal(result.merchants[0].amount, 90.3);
  assert.equal(result.categories[0].name, "Food & Dining");
  assert.equal(result.unknown, 1);
  assert.equal(dailyReport(rows, "2026-12-25").rows.length, 0);
});
