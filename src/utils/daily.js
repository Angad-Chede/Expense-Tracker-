import { total } from "./planner.js";

const dayMs = 86400000;
const istOffset = 330 * 60000;

export function indiaDay(now = Date.now(), days = 0) {
  return new Date(now + istOffset + days * dayMs).toISOString().slice(0, 10);
}

export function reportDate(now = Date.now()) {
  return indiaDay(now, new Date(now + istOffset).getUTCHours() < 21 ? -1 : 0);
}

export function groups(items, label) {
  const buckets = new Map();
  for (const item of items) {
    const name = label(item).trim() || "Unknown";
    const key = name.toLowerCase().replace(/\s+/g, " ");
    if (!buckets.has(key)) buckets.set(key, { name, items: [] });
    buckets.get(key).items.push(item);
  }
  return [...buckets.values()]
    .map((group) => ({
      ...group,
      amount: total(group.items),
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function dailyReport(entries, day) {
  const rows = entries.filter((e) => e.date === day);
  const outgoing = rows.filter((e) => !e.income);
  const incoming = rows.filter((e) => e.income);
  return {
    rows,
    count: outgoing.length,
    spent: total(outgoing),
    received: total(incoming),
    merchants: groups(outgoing, (e) => e.name),
    categories: groups(outgoing, (e) => e.category || "Other"),
    unknown: outgoing.filter((e) => !e.category || e.category === "Other").length,
  };
}
