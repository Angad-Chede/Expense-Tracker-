import { dateKey } from "./planner.js";

export function draftFromLink(fragment, now = Date.now()) {
  if (!fragment.startsWith("#draft=") || fragment.length > 3000) return null;
  try {
    const { id, source, time, paise, income, name } = JSON.parse(decodeURIComponent(fragment.slice(7)));
    if (!["PhonePe", "Google Pay"].includes(source) || typeof income !== "boolean" ||
        typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
        typeof name !== "string" || name.length > 65 || !Number.isSafeInteger(paise) ||
        paise < 1 || paise > 1000000000 || !Number.isSafeInteger(time) ||
        time < 1577836800000 || time > now + 300000) return null;
    return { id, source, income, name, amount: paise / 100,
      date: new Date(time + 330 * 60000).toISOString().slice(0, 10) };
  } catch {
    return null;
  }
}

export function matchingPayment(entries, draft) {
  if (entries.some(item => item.draftId === draft.id)) return "saved";
  return entries.some(item => item.date === draft.date &&
    Number(item.amount) === draft.amount && item.income === draft.income) ? "possible" : "new";
}

export function paymentEntry(form, draft) {
  const income = form.get("type") === "income";
  const name = form.get("name").trim();
  const date = form.get("date");
  const amount = Number(form.get("amount"));
  if (!name || !date || date > dateKey(new Date()) || !(amount > 0 && amount <= 10000000)) return null;
  return { income, name, amount, category: form.get("category"), date,
    created: Date.now(), draftId: draft.id, paymentApp: draft.source };
}
