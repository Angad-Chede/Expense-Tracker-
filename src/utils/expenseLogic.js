import { read, write } from "./storage.js";

export function getExpenses() {
  return read("expenses", []);
}

export function saveExpenses(expenses) {
  write({ expenses });
}

export function getBalance() {
  return Number(read("balance", 0)) || 0;
}

export function saveBalance(balance) {
  const num = Number(balance);
  write({ balance: isNaN(num) ? 0 : num });
}

export function calculateCurrentBalance(expenses, balance) {
  const spent = expenses.reduce((sum, e) => {
  const amount = Number(e.amount);
  return sum + (isNaN(amount) ? 0 : amount);
}, 0);
  return balance - spent;
}

export function addExpense(expenses, name, amount) {
  const now = new Date();

  const expense = {
    name,
    amount: Number(amount),
    date: now.toISOString().split("T")[0],
    time: now.getHours(),
  };

  const updated = [...expenses, expense];

  saveExpenses(updated);

  return updated;
}

export function groupExpensesByDate(expenses) {
  const grouped = {};

  expenses.forEach((e) => {
    if (!grouped[e.date]) grouped[e.date] = [];
    grouped[e.date].push(e);
  });

  return grouped;
}

export function deleteExpense(expenses, index) {
  const updated = expenses.filter((_, i) => i !== index);
  saveExpenses(updated);
  return updated;
}

export function getUserProfile() {
  return {
    fullName: "", email: "", phone: "", currency: "INR", monthlyBudget: "", bio: "",
    ...read("userProfile", {}),
  };
}

export function saveUserProfile(profile) {
  write({ userProfile: profile });
}