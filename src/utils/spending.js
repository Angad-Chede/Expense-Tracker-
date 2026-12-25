import { groups, indiaDay } from "./daily.js";
import { total } from "./planner.js";

export const modes = ["Daily", "Monthly", "Yearly"];
const widths = { Daily: 10, Monthly: 7, Yearly: 4 };
const iso = date => date.toISOString().slice(0, 10);
const utc = date => new Date(date + "T00:00:00Z");

export function period(date, mode) {
  return date.slice(0, widths[mode]);
}

export function move(date, mode, delta) {
  const d = utc(date);
  if (mode === "Daily") d.setUTCDate(d.getUTCDate() + delta);
  if (mode === "Monthly") d.setUTCMonth(d.getUTCMonth() + delta, 1);
  if (mode === "Yearly") d.setUTCFullYear(d.getUTCFullYear() + delta, 0, 1);
  return iso(d);
}

export function periodLabel(day, mode) {
  return utc(day).toLocaleDateString("en-GB", {
    timeZone: "UTC", year: "numeric",
    month: mode === "Yearly" ? undefined : "long",
    day: mode === "Daily" ? "numeric" : undefined,
  });
}

export function spending(entries, day, mode, today = indiaDay()) {
  const scope = period(day, mode);
  const daily = mode === "Daily";
  const yearly = mode === "Yearly";
  const start = daily ? move(day, mode, -6) : move(day, mode, 0);
  const count = daily ? 7 : yearly ? 12 : utc(move(move(day, mode, 1), "Daily", -1)).getUTCDate();
  const payments = [];
  const buckets = new Map();
  for (const row of entries) {
    if (row.income || !(row.amount > 0) || !Number.isFinite(Number(row.amount)) ||
        !row.date || row.date < start || row.date > today) continue;
    if (row.date.startsWith(scope)) payments.push(row);
    const key = yearly ? row.date.slice(0, 7) + "-01" : row.date;
    buckets.set(key, (buckets.get(key) || 0) + Math.round(row.amount * 100));
  }
  const bars = Array.from({ length: count }, (_, i) => {
    const date = move(start, yearly ? "Monthly" : "Daily", i);
    const label = yearly ? utc(date).toLocaleString("en-GB", { month: "short", timeZone: "UTC" })
      : daily ? utc(date).toLocaleString("en-GB", { weekday: "short", timeZone: "UTC" })
      : String(i + 1);
    return { date, label, amount: (buckets.get(date) || 0) / 100 };
  });
  return {
    bars, spent: total(payments), count: payments.length,
    categories: groups(payments, e => e.category || "Other"),
    payees: groups(payments, e => e.name || "Unknown"),
  };
}
