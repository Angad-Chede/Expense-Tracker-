import { snapshot, paired, write, synchronize } from "./storage.js";
import { total, round } from "./planner.js";

const bucket = (e) => [e.date, Number(e.income), Math.round(e.amount * 100)].join(":");
const signature = (e) => bucket(e) + ":" + e.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes, 0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
}

// Save only a digest of the reference, never the original bank ID.
export async function identify(rows) {
  const result = [];
  for (let i = 0; i < rows.length; i += 100) {
    const part = await Promise.all(
      rows.slice(i, i + 100).map(async ({ reference, ...entry }) => ({
        ...entry,
        bankPrint: await digest(signature(entry)),
        ...(reference && { bankRef: await digest(Number(entry.income) + ":" + reference) }),
      })),
    );
    result.push(...part);
  }
  return result;
}

export function compare(rows, data = snapshot()) {
  const refs = new Set(),
    dates = new Set(),
    prints = new Map();
  function remember(key, ref) {
    if (!prints.has(key) || !ref) prints.set(key, ref || "");
  }
  function add(e) {
    if (e.bankRef) refs.add(e.bankRef);
    dates.add(bucket(e));
    remember(signature(e), e.bankRef);
    if (e.bankPrint) remember(e.bankPrint, e.bankRef);
  }
  data.expenses.forEach((e) => add({ ...e, income: false }));
  data.incomes.forEach((e) => add({ ...e, income: true }));
  return rows.map((e) => {
    const existing = prints.get(e.bankPrint) ?? prints.get(signature(e));
    // Distinct references may represent legitimate same-price payments.
    const duplicate = refs.has(e.bankRef) || (existing !== undefined && (!existing || !e.bankRef));
    const status = duplicate
      ? "duplicate"
      : dates.has(bucket(e))
        ? "similar"
        : e.review
          ? "review"
          : "ready";
    add(e);
    return { ...e, status, selected: status === "ready" };
  });
}

export async function commitImport(rows, context) {
  const state = paired();
  if ((state?.key ?? null) !== context.key) throw Error("Pairing changed. Reopen this statement.");
  if (state && (await synchronize()) !== "Synced")
    throw Error("Resolve the conflict in Private sync before importing.");
  const data = snapshot();
  if (
    (paired()?.key ?? null) !== context.key ||
    (data.userProfile.currency || "INR") !== context.currency
  )
    throw Error("Your ledger or currency changed. Reopen the statement.");
  const checked = compare(rows, data);
  if (
    checked.some((e, i) => rows[i].selected && (e.status === "duplicate" || e.status !== rows[i].status))
  )
    return {
      changed: true,
      rows: checked.map((e, i) => ({
        ...e,
        selected: rows[i].selected && e.status === rows[i].status && e.status !== "duplicate",
      })),
    };
  const selected = rows.filter((e) => e.selected);
  if (!selected.length) throw Error("Select at least one new transaction.");
  const now = Date.now();
  const entries = selected.map(({ name, income, amount, category, date, bankRef, bankPrint }, i) => ({
    name,
    income,
    amount,
    category,
    date,
    bankRef,
    bankPrint,
    created: now + i,
  }));
  const income = entries.filter((e) => e.income);
  const expenses = entries.filter((e) => !e.income);
  const next = {
    expenses: data.expenses.concat(expenses),
    incomes: data.incomes.concat(income),
    // The original balance field stores funds before expenses are deducted.
    balance: round(data.balance + total(context.keepBalance ? expenses : income)),
  };
  if (new TextEncoder().encode(JSON.stringify({ ...data, ...next })).length > 2000000)
    throw Error("This import would exceed the 2 MB ledger limit. Select fewer transactions.");
  write(next, false);
  const status = state ? await synchronize().catch(() => "Pending") : "Local only";
  // The receipt only lives on the confirmation screen. Never restore over a later edit.
  async function undo() {
    if ((paired()?.key ?? null) !== context.key) throw Error("The paired device changed.");
    if (state && (await synchronize()) !== "Synced")
      throw Error("Resolve sync before undoing this import.");
    const current = snapshot();
    if (
      (paired()?.key ?? null) !== context.key ||
      JSON.stringify(current) !== JSON.stringify({ ...data, ...next })
    )
      throw Error("The ledger changed after import. Review individual transactions instead.");
    write({ expenses: data.expenses, incomes: data.incomes, balance: data.balance }, false);
    return state ? synchronize().catch(() => "Pending") : "Local only";
  }
  return { count: entries.length, spent: total(expenses), received: total(income), status, undo };
}
