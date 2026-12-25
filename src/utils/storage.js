// A paired ledger is a separate snapshot. Disconnecting reveals the original local ledger.
const slot = "planner.private.v1";
export const paired = () => JSON.parse(localStorage.getItem(slot) || "null");

export function read(key, fallback) {
  const state = paired();
  return state ? state.data[key] ?? fallback : JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
}

export function snapshot() {
  return {
    expenses: read("expenses", []), incomes: read("incomes", []),
    balance: Number(read("balance", 0)), userProfile: read("userProfile", {}),
  };
}

function persist(state) {
  localStorage.setItem(slot, JSON.stringify(state));
}

export function write(changes, notify = true) {
  const state = paired();
  if (!state) {
    const previous = [];
    try {
      for (const [key, value] of Object.entries(changes)) {
        const old = localStorage.getItem(key);
        localStorage.setItem(key, JSON.stringify(value));
        previous.push([key, old]);
      }
    } catch (error) {
      for (const [key, value] of previous.reverse()) {
        if (value == null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      throw error;
    }
    return;
  }
  persist({ ...state, data: { ...state.data, ...changes }, dirty: true });
  if (notify) window.dispatchEvent(new Event("ledgerchange"));
}

async function request(key, body) {
  const response = await fetch("/api/ledger", {
    method: body ? "PUT" : "GET",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000),
  }).catch(() => { throw Error("Offline or unreachable. Retry when connected."); });
  if (response.status === 401) throw Error("Check your pairing key.");
  if (response.status === 413) throw Error("Ledger exceeds the 2 MB sync limit.");
  if (response.status === 409) throw Error("Another device saved first. Retry sync.");
  if (!response.ok) throw Error("Sync unavailable. Changes stay on this device.");
  if (!response.headers.get("content-type")?.includes("application/json")) throw Error("Use the deployed app for sync.");
  const result = await response.json();
  if (!Object.hasOwn(result, "version")) throw Error("Unexpected server reply.");
  return result;
}

export async function connect(key) {
  const remote = await request(key);
  if (paired()) throw Error("Already paired in another tab.");
  if (!remote.data && !window.confirm("Start private sync with this browser’s real transactions, balance and profile? Sample entries and login details are excluded.")) return false;
  persist({ key, version: remote.version, data: remote.data || snapshot(), dirty: !remote.data });
  return true;
}

export function disconnect() {
  localStorage.removeItem(slot);
}

export async function synchronize(choice) {
  const before = paired();
  if (!before) return "Local only";
  const remote = await request(before.key);
  const latest = paired();
  if (!latest || latest.key !== before.key || latest.version !== before.version) return "Retrying";
  if (remote.version !== latest.version) {
    if (latest.dirty && !choice) return "Conflict";
    if (choice !== "local") {
      if (!remote.data) throw Error("Remote ledger missing. Your copy is safe.");
      persist({ ...latest, ...remote, dirty: false });
      window.dispatchEvent(new Event("storage"));
      return "Synced";
    }
  }
  if (latest.dirty) {
    const { version } = await request(latest.key, { version: remote.version, data: latest.data });
    const current = paired();
    if (!current || current.key !== latest.key || current.version !== latest.version) return "Retrying";
    const dirty = JSON.stringify(current.data) !== JSON.stringify(latest.data);
    persist({ ...current, version, dirty });
    if (dirty) return "Pending";
  }
  return "Synced";
}
