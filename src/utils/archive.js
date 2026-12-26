import { paired, snapshot, write } from "./storage.js";
import { indiaDay } from "./daily.js";

const encoder = new TextEncoder();
const limit = 8 * 1024 * 1024;
async function keyFor(password, header) {
  if (password.length < 12 || password.length > 256) throw Error("Use a password of 12–256 characters.");
  const raw = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: header.slice(4,20),
  }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt","decrypt"]);
}

export async function seal(data, password) {
  const header = crypto.getRandomValues(new Uint8Array(32));
  header.set(encoder.encode("PLN1"));
  const bytes = encoder.encode(JSON.stringify(data));
  if (bytes.length + 48 > limit) throw Error("Backup exceeds 8 MB.");
  const key = await keyFor(password, header);
  const result = await crypto.subtle.encrypt({ name: "AES-GCM", iv: header.slice(20), additionalData: header }, key, bytes);
  const output = new Uint8Array(32 + result.byteLength);
  output.set(header);
  output.set(new Uint8Array(result),32);
  return output;
}

export async function unseal(bytes, password) {
  if (bytes.length < 48 || bytes.length > limit || new TextDecoder().decode(bytes.slice(0,4)) !== "PLN1")
    throw Error("Choose a Planner backup up to 8 MB.");
  const header = bytes.slice(0,32);
  const key = await keyFor(password,header);
  try {
    const decoded = await crypto.subtle.decrypt({name:"AES-GCM", iv:header.slice(20), additionalData:header},key,bytes.slice(32));
    return JSON.parse(new TextDecoder().decode(decoded));
  } catch { throw Error("Check the backup file and password."); }
}

function validDate(date) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
}

export function phoneRows(records, currency) {
  if (currency !== "INR") throw Error("Phone backups require an INR ledger.");
  if (!Array.isArray(records) || records.length > 20000) throw Error("Choose a Private Planner phone backup.");
  const seen = new Set();
  const rows = [], skipped = [];
  const today = indiaDay();
  records.forEach(({date,name,category,paise,token,excluded},i) => {
    if (!validDate(date) || date > today || !Number.isSafeInteger(paise) || paise < 1 || paise > 1e9 ||
        typeof name !== "string" || !name.trim() || name.length > 64 || typeof category !== "string" ||
        category.length > 40 || !/^[a-zA-Z0-9+/]{43}=$/.test(token) || seen.has(token))
      throw Error("Invalid phone backup record.");
    seen.add(token);
    if (excluded) skipped.push({row:i+1,reason:"Excluded on phone"});
    else rows.push({date,name,category:category === "Food & dining" ? "Food & Dining" : category || "Other",
      amount:paise/100, reference:"phone:"+token, income:false,row:i+1});
  });
  if (!rows.length) throw Error("No included payments in this backup.");
  return {rows,skipped};
}

export function validateWeb(data) {
  if (!data || !Array.isArray(data.expenses) || !Array.isArray(data.incomes) ||
      !Number.isFinite(data.balance) || !data.userProfile || typeof data.userProfile !== "object" ||
      Array.isArray(data.userProfile) || encoder.encode(JSON.stringify(data)).length > 2000000)
    throw Error("Invalid web ledger or larger than 2 MB.");
  for (const row of [...data.expenses,...data.incomes]) {
    if (!row || typeof row.name !== "string" || !validDate(row.date) ||
        !["string","number"].includes(typeof row.amount) || !Number.isFinite(Number(row.amount)) ||
        (row.income != null && typeof row.income !== "boolean") ||
        !(Number(row.amount)>0) || (row.category != null && typeof row.category !== "string"))
      throw Error("Invalid transaction in web backup.");
  }
  if (Object.values(data.userProfile).some(value=>value!==null && typeof value==="object") ||
      (data.userProfile.currency && !/^[A-Za-z]{3}$/.test(data.userProfile.currency)) ||
      !Number.isFinite(Number(data.userProfile.monthlyBudget || 0))) throw Error("Invalid backup profile.");
  new Intl.NumberFormat("en",{style:"currency",currency:data.userProfile.currency || "INR"});
  return { expenses:data.expenses, incomes:data.incomes, balance:data.balance, userProfile:data.userProfile };
}

export function restoreWeb(data) {
  const current = snapshot();
  if (paired() || current.expenses.length || current.incomes.length || current.balance || Object.keys(current.userProfile).length)
    throw Error("Restore requires an empty, unpaired browser profile.");
  write(validateWeb(data));
}
