import { paired, read, write } from "./storage.js";
import { getBalance, getExpenses, getUserProfile, saveExpenses } from "./expenseLogic.js";

export const categories = [
  "Food & Dining",
  "Shopping",
  "Transport",
  "Entertainment",
  "Groceries",
  "Housing",
  "Bills",
  "Health",
  "Other",
];
export const sources = ["Salary", "Freelance", "Investment", "Refund", "Other"];
export const round = (n) => Math.round(n * 100) / 100;
export const total = (items) =>
  items.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100;
export const dateKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
export const asDate = (key) => new Date(key + "T12:00:00");
export const shift = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
export const displayDate = (key) =>
  asDate(key).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export function formatter(currency = "INR", minimumFractionDigits = 0) {
  const format = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits,
    maximumFractionDigits: 2,
  });
  return (value) => format.format(round(value));
}

// Preview entries are created in memory only. Saving the first real record exits the preview.
function preview(today) {
  const entries = [];
  function record(days, name, amount, category, income = false) {
    entries.push({
      date: dateKey(shift(today, -days)),
      name,
      amount,
      category,
      income,
      index: entries.length,
    });
  }
  record(0, "Spotify Premium", 119, "Entertainment");
  record(0, "Swiggy", 480, "Food & Dining");
  record(1, "Uber", 325, "Transport");
  record(1, "Freelance project", 1700, "Freelance", true);
  record(2, "Apple Store", 2990, "Shopping");
  record(2, "Starbucks", 370, "Food & Dining");
  const spending = [650, 1870, 1250, 5620, 2350, 3160, 1800, 1200, 2390, 3510, 1550, 2540, 1100];
  const income = [1500, 900, 3050, 2120, 3950, 7350, 3850, 4890, 1680, 2300, 4190, 3700, 600];
  const merchants = [
    ["Fresh Mart", "Groceries"],
    ["Amazon", "Shopping"],
    ["Metro", "Transport"],
    ["Zomato", "Food & Dining"],
    ["Electricity", "Bills"],
    ["Nike", "Shopping"],
  ];
  spending.forEach((amount, i) => {
    const [name, category] = merchants[i % merchants.length];
    record(4 + i * 2, name, amount, category);
    record(5 + i * 2, "Design studio", income[i], "Freelance", true);
  });
  record(3, "Cashback", 1200, "Refund", true);
  record(33, "Salary", 39800, "Salary", true);
  record(40, "Rent", 19500, "Housing");
  record(52, "Travel", 9400, "Transport");
  const spent = total(
    entries.filter((e) => !e.income && e.date.slice(0, 7) === dateKey(today).slice(0, 7)),
  );
  const budget = Math.max(1000, Math.round(spent / 0.65 / 1000) * 1000);
  entries.sort((a, b) => b.date.localeCompare(a.date));
  return { entries, balance: 84250, budget, demo: true };
}

export function readLedger(today) {
  const profile = getUserProfile();
  if (
    !paired() && !["expenses", "balance", "userProfile", "loggedInUser", "plannerStarted", "incomes"].some(
      (key) => localStorage.getItem(key) !== null,
    )
  ) {
    return preview(today);
  }
  const expenses = getExpenses();
  const incomes = read("incomes", []);
  const entries = [expenses, incomes].flatMap((items, type) =>
    items.map((e, index) => ({ category: "Other", ...e, index, income: Boolean(type) })),
  );
  entries.sort(
    (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0) || b.index - a.index,
  );
  return {
    entries,
    balance: round(getBalance() - total(expenses)),
    budget: Number(profile.monthlyBudget) || 0,
    demo: false,
  };
}

// The original balance key includes all additions, including those without a date.
export function updateEntry(original, next) {
  const income = original?.income ?? next.income;
  const items = income ? read("incomes", []) : getExpenses();
  const existing = original && items[original.index];
  if (original && (!existing || existing.created !== original.created)) return;
  if (original) {
    if (next) items[original.index] = { ...existing, ...next };
    else items.splice(original.index, 1);
  } else items.push(next);
  if (income) {
    write({
      incomes: items,
      balance: round(getBalance() - Number(existing?.amount || 0) + Number(next?.amount || 0)),
    });
  } else saveExpenses(items);
}

export function overview({ entries, balance }, today, days) {
  const first = dateKey(shift(today, 1 - days));
  const prior = dateKey(shift(today, 1 - days * 2));
  const buckets = Array.from({ length: days === 30 ? 15 : days === 90 ? 18 : days }, () => [0, 0]);
  const step = days / buckets.length;
  const previous = [0, 0];
  const current = [0, 0];
  const dates = buckets.map((_, i) => dateKey(shift(today, (i + 1) * step - days)));
  const labels = dates.map((date) => {
    const end = asDate(date);
    const start = shift(end, 1 - step);
    const short = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    if (step === 1) return short(end);
    return (start.getMonth() === end.getMonth() ? start.getDate() : short(start)) + "–" + short(end);
  });
  for (const entry of entries) {
    const type = entry.income ? 0 : 1;
    if (entry.date < prior) continue;
    if (entry.date < first) previous[type] += Number(entry.amount);
    else {
      const i = dates.findIndex((d) => d >= entry.date);
      if (i < 0) continue;
      buckets[i][type] += Number(entry.amount);
      current[type] += Number(entry.amount);
    }
  }
  let running = balance - current[0] + current[1];
  const start = running;
  const series = buckets.map(([plus, minus]) => {
    running += plus - minus;
    return [running, plus, minus];
  });
  return [balance, ...current].map((value, index) => ({
    value: round(value),
    before: round([start, ...previous][index]),
    points: series.map((values, i) => ({
      value: round(values[index]),
      label: labels[i],
    })),
  }));
}
