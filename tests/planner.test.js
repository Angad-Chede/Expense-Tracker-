import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { dateKey, formatter, overview, readLedger, updateEntry } from "../src/utils/planner.js";

const today = new Date(2026, 11, 22, 1);
const entry = {
  date: dateKey(today),
  name: "Coffee",
  amount: 12.34,
  category: "Food & Dining",
  income: false,
};
const values = new Map();

beforeEach(() => {
  values.clear();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
});

test("the preview never persists and is replaced by the first record", () => {
  const sample = readLedger(today);
  assert.ok(sample.demo && sample.entries.length > 5);
  assert.equal(values.size, 0);
  updateEntry(null, entry);
  const ledger = readLedger(today);
  assert.equal(ledger.demo, false);
  assert.equal(ledger.entries.length, 1);
  assert.equal(ledger.balance, -12.34);
  assert.equal(ledger.budget, 0);
  updateEntry(ledger.entries[0], null);
  assert.deepEqual(readLedger(today).entries, []);
});

test("legacy funds and unclassified expenses survive income and expense changes", () => {
  localStorage.setItem("balance", "300.20");
  localStorage.setItem("userProfile", JSON.stringify({ monthlyBudget: "1000" }));
  localStorage.setItem(
    "expenses",
    JSON.stringify([{ name: "Bus", date: "2026-12-21", amount: 10.1, time: 17 }]),
  );
  const original = readLedger(today);
  assert.equal(original.balance, 290.1);
  assert.equal(original.budget, 1000);
  assert.equal(original.entries[0].category, "Other");
  updateEntry(null, entry);
  const income = { ...entry, income: true, amount: 100, name: "Pay", category: "Salary" };
  updateEntry(null, income);
  const current = readLedger(today);
  assert.equal(current.balance, 377.76);
  updateEntry(
    current.entries.find((e) => e.income),
    { ...income, amount: 80 },
  );
  assert.equal(readLedger(today).balance, 357.76);
  updateEntry(
    current.entries.find((e) => e.income),
    null,
  );
  assert.equal(readLedger(today).balance, 277.76);
  updateEntry(
    current.entries.find((e) => e.name === "Coffee"),
    { ...entry, amount: 15 },
  );
  assert.equal(readLedger(today).balance, 275.1);
  updateEntry(readLedger(today).entries[0], null);
  assert.deepEqual(readLedger(today), original);
});

test("period totals, prior periods and closing balances agree across year boundaries", () => {
  const end = new Date(2027, 0, 1);
  const entries = ["2026-12-18", "2026-12-19", "2026-12-25", "2026-12-26", "2027-01-01"].map(
    (date, i) => ({ ...entry, date, amount: i + 1 }),
  );
  const ledger = { entries, balance: 85 };
  const stats = overview(ledger, end, 7);
  assert.deepEqual(
    stats.map((s) => [s.value, s.before]),
    [
      [85, 94],
      [0, 0],
      [9, 5],
    ],
  );
  for (const days of [7, 30, 90]) {
    const [balance, income, expenses] = overview(ledger, end, days);
    assert.equal(balance.points.at(-1).value, 85);
    for (const s of [income, expenses])
      assert.equal(
        s.points.reduce((n, p) => n + p.value, 0),
        s.value,
      );
  }
  assert.equal(overview(ledger, end, 30)[2].points.at(-1).label, "31 Dec–1 Jan");
});

test("React renders the preview, all dashboard tools and the empty state", async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
  });
  try {
    const { default: Dashboard } = await server.ssrLoadModule("/src/components/Dashboard.jsx");
    const { History, EntryForm, Reports } = await server.ssrLoadModule(
      "/src/components/Transactions.jsx",
    );
    const dashboard = () => renderToStaticMarkup(h(MemoryRouter, {}, h(Dashboard)));
    const html = dashboard();
    for (const label of [
      "Demo data",
      "Financial overview",
      "Spending calendar",
      "Monthly budget",
      "Recent transactions",
      "Import bank statement",
    ]) {
      assert.ok(html.includes(label));
    }
    assert.equal(html.match(/role="slider"/g).length, 3);
    assert.doesNotMatch(html, /NaN|undefined/);
    const props = { entries: readLedger(today).entries, today, money: formatter(), currency: "INR" };
    const history = renderToStaticMarkup(h(MemoryRouter, {}, h(History, props)));
    assert.match(history, /Spotify/);
    assert.match(history, /href="\/import"/);
    assert.match(renderToStaticMarkup(h(Reports, props)), /All-time spending/);
    assert.match(renderToStaticMarkup(h(EntryForm, props)), /Add expense/);
    assert.match(renderToStaticMarkup(h(EntryForm, { ...props, initialIncome: true })), /Add balance/);
    localStorage.setItem("plannerStarted", 1);
    const empty = dashboard();
    assert.doesNotMatch(empty, /Demo data|Spotify|NaN/);
    assert.match(empty, /No transactions/);
    assert.match(empty, /class="budget-stats".*aria-label="Set budget".*<\/span>Set<\/button>/);
    updateEntry(null, entry);
    assert.match(dashboard(), /Coffee/);
  } finally {
    await server.close();
  }
});
