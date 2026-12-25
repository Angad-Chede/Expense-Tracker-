import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { columns, parseRows, parseDate, readDelimited } from "../src/utils/statement.js";
import { pdfTable } from "../src/utils/statementFiles.js";
import { readLedger, updateEntry } from "../src/utils/planner.js";
import { compare, identify, commitImport } from "../src/utils/importLedger.js";
import { connect, paired, snapshot, write } from "../src/utils/storage.js";
import { suggestCategory } from "../src/utils/categories.js";

const context = { currency: "INR", key: null };
const ledger = () => readLedger(new Date());
const parse = (text) => {
  const table = readDelimited(text);
  return parseRows(table, columns(table.rows[table.index]));
};
const bank = `Statement,unknown customer
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
05/02/2025,"UPI-Swiggy, lunch",000111222333,06/02/2025,"1,225.50",,800
06/02/2025,Salary,UTR009911,06/02/2025,,"1,20,000.20",120800.20
06/02/2025,Salary,UTR009911,06/02/2025,,"1,20,000.20",120800.20`;
const prepare = async (text) => compare(await identify(parse(text).rows));
beforeEach(() => {
  const db = new Map();
  globalThis.localStorage = {
    getItem: (k) => db.get(k) ?? null,
    setItem: (k, v) => db.set(k, String(v)),
    removeItem: (k) => db.delete(k),
  };
});

test("Indian bank export, quoted narration and income update the balance only once", async () => {
  write({ balance: 100 });
  const rows = await prepare(bank);
  assert.deepEqual(
    rows.map((r) => r.status),
    ["ready", "ready", "duplicate"],
  );
  assert.deepEqual(
    rows.map((r) => r.category),
    ["Food & Dining", "Salary", "Salary"],
  );
  assert.equal(rows[0].date, "2025-02-05");
  assert.equal((await commitImport(rows, context)).count, 2);
  assert.equal(ledger().balance, 118874.7);
  assert.ok(!JSON.stringify(snapshot()).includes("UTR009911"));
  assert.ok((await prepare(bank)).every((r) => r.status === "duplicate"));
  assert.equal((await commitImport(rows, context)).changed, true);
  assert.equal(ledger().entries.length, 2);
});

test("manual matches, repeated rows and similar same-day purchases", async () => {
  updateEntry(null, { name: "Uber", amount: 30, income: false, date: "2025-01-01" });
  const rows = await prepare(`Date;Description;Amount;Type;UTR
01-Jan-25;UBER;30;DR;100001
01-Jan-25;Cafe;30;DR;100002
01-Jan-25;Cafe;30;DR;100003
01-Jan-25;Cafe;30;DR;100003
01-Jan-25;Cashback;30;CR;100004`);
  assert.deepEqual(
    rows.map((r) => r.status),
    ["duplicate", "similar", "similar", "duplicate", "ready"],
  );
  assert.equal(rows[1].selected, false);
  rows[1].selected = true;
  await commitImport(rows, context);
  assert.equal(ledger().entries.length, 3);
  assert.equal(ledger().balance, -30);
});

test("overlapping uploads preserve identity after editing and skip the same reference", async () => {
  const data = "Date,Description,Amount\n2025-01-02,Petrol,-123.99";
  await commitImport(await prepare(data), context);
  const old = ledger().entries[0];
  updateEntry(old, {
    name: "Renamed",
    amount: 129.34,
    category: "Transport",
    date: old.date,
    created: old.created,
  });
  assert.equal((await prepare(data))[0].status, "duplicate");
  await commitImport(await prepare(bank), context);
  const overlap = await prepare(
    "Date,Details,Amount,UTR\n07/02/2025,New name,120000.20,UTR009911\n08/02/2025,Blinkit,-12.55,UTR009922",
  );
  assert.deepEqual(
    overlap.map((r) => r.status),
    ["duplicate", "ready"],
  );
});

test("invalid, pending, conflicting, zero and non-INR rows never affect the ledger", () => {
  const result = parse(`Date,Particulars,Debit,Credit,Status,Currency
31/02/2024,Rent,125,,Success,INR
02/03/2025,Rent,20,20,Success,INR
02/03/2025,Rent,0,0,Success,INR
02/03/2025,Rent,130,,Pending,INR
02/03/2025,Rent,55,,Success,USD
02/03/2025,Rent,abc,,Success,INR
02/03/2025,Rent,100,,Success,INR`);
  assert.equal(result.rows.length, 1);
  assert.equal(result.skipped.length, 6);
  assert.equal(ledger().demo, true);
  assert.equal(parseDate("02/03/25", "mdy"), "2025-02-03");
  assert.equal(parseDate("Feb 3, 2025"), "2025-02-03");
});

test("tabs, UPI reference normalization, amount suffixes and category rules", async () => {
  const rows = await prepare(
    "Txn Date\tRemarks\tAmount\n10/02/25\tUPI/DR/123456789012/Zepto\t₹125.10 Dr\n10/02/25\tUPI/DR/123456789012/Zepto order\t125.10 Dr\n11/02/25\tInterest\tRs. 100 (Cr)",
  );
  assert.deepEqual(
    rows.map((r) => r.status),
    ["ready", "duplicate", "ready"],
  );
  assert.deepEqual(
    rows.map((r) => r.category),
    ["Groceries", "Groceries", "Investment"],
  );
  assert.ok(!rows[0].name.includes("123456789012"));
  assert.equal(suggestCategory("Swiggy Instamart", false), "Groceries");
  assert.equal(suggestCategory("Amazon refund", true), "Refund");
  assert.equal(suggestCategory("Unknown shop", false), "Other");
});

test("a ledger change between preview and approval is checked before writing", async () => {
  const rows = await prepare(bank);
  updateEntry(null, { name: "Cash", amount: 1225.5, income: false, date: "2025-02-05" });
  const result = await commitImport(rows, context);
  assert.equal(result.changed, true);
  assert.equal(result.rows[0].selected, false);
  assert.equal(ledger().entries.length, 1);
});

test("browser storage failure rolls back earlier writes", async () => {
  const rows = await prepare(bank);
  const setter = localStorage.setItem;
  localStorage.setItem = (key, v) => {
    if (key === "balance") throw Error("quota");
    setter(key, v);
  };
  await assert.rejects(commitImport(rows, context), /quota/);
  assert.equal(ledger().demo, true);
});

test("paired imports use one versioned upload and do not repeat", async (t) => {
  const key = "test";
  let saved = { data: snapshot(), version: "v1" },
    uploads = 0;
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    if (opts.method === "GET") return Response.json(saved);
    const body = JSON.parse(opts.body);
    assert.equal(body.version, saved.version);
    saved = { version: "v2", data: body.data };
    uploads++;
    return Response.json({ version: saved.version });
  });
  await connect(key);
  const rows = await prepare(bank);
  assert.equal((await commitImport(rows, { ...context, key })).status, "Synced");
  assert.equal(paired().dirty, false);
  assert.ok((await prepare(bank)).every((r) => r.status === "duplicate"));
  assert.equal(uploads, 1);
  assert.equal(saved.data.expenses.length, 1);
  assert.equal(saved.data.incomes.length, 1);
});

test("PDF column positions preserve blank amounts across pages", () => {
  const page = (pos, date) =>
    [
      ["Date", "Description", "Debit", "Credit", "Balance"].map((str, i) => ({
        str,
        width: 30,
        transform: [0, 0, 0, 0, 100 * i, 700],
      })),
      [date, "Metro", pos === 2 ? "100" : "", pos === 3 ? "200" : "", "2000"].map((str, i) => ({
        str,
        width: 40,
        transform: [0, 0, 0, 0, 100 * i, 600],
      })),
    ].flat();
  const table = pdfTable([page(2, "01/01/25"), page(3, "02/01/25")]);
  const result = parseRows(table, columns(table.rows[0]));
  assert.deepEqual(
    result.rows.map((r) => [r.income, r.amount]),
    [
      [false, 100],
      [true, 200],
    ],
  );
  assert.throws(() => pdfTable([[]]), /No readable/);
});

test("historical entries can leave an already reconciled balance unchanged", async () => {
  write({ balance: 190.5 });
  const result = await commitImport(await prepare(bank), { ...context, keepBalance: true });
  assert.equal(ledger().balance, 190.5);
  assert.equal(ledger().entries.length, 2);
  await result.undo();
  assert.equal(ledger().balance, 190.5);
});

test("undo restores existing transactions and balance and rejects stale receipts", async () => {
  write({ balance: 55.45 });
  updateEntry(null, { date: "2024-12-20", name: "Metro", income: false, amount: 5 });
  const before = snapshot();
  const receipt = await commitImport(await prepare(bank), context);
  await receipt.undo();
  assert.deepEqual(snapshot(), before);
  const next = await commitImport(await prepare(bank), context);
  updateEntry(null, { date: "2025-01-01", income: false, name: "Bus", amount: 20 });
  await assert.rejects(next.undo(), /changed/);
  assert.equal(ledger().entries.length, 4);
});

test("payment-app descriptions and currency headers are checked before saving", () => {
  const rows = parse(
    "Date,Transaction details,Amount (INR)\n01/01/25,Paid to Uber,₹ 98\n02/01/25,Received from R,+ ₹ 58\n03/01/25,Electricity,−₹ 60",
  ).rows;
  assert.deepEqual(
    rows.map((r) => r.income),
    [false, true, false],
  );
  assert.throws(() => parse("Date,Description,Amount (USD)\n2025-01-01,Lunch,-20"), /currencies/);
});
