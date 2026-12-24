import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import PageWrapper from "./PageWrapper";
import { connect, disconnect, paired, snapshot, synchronize } from "../utils/storage";

let pending;
function sync(choice) {
  if (pending) return choice ? pending.then(() => sync(choice)) : pending;
  pending = synchronize(choice)
    .catch(error => error.message)
    .finally(() => { pending = null; });
  return pending;
}

export function SyncStatus() {
  const { pathname } = useLocation();
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    async function refresh(event) {
      if (!paired() || document.hidden) return;
      if (event?.type !== "ledgerchange" &&
          (pathname === "/profile" || document.querySelector("dialog[open]"))) return;
      const message = await sync();
      if (active) setStatus(message);
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    function save() {
      if (pending) pending.then(() => refresh({ type: "ledgerchange" }));
      else refresh({ type: "ledgerchange" });
    }
    window.addEventListener("ledgerchange", save);
    const events = ["online", "focus", "pageshow"];
    events.forEach(name => window.addEventListener(name, refresh));
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("ledgerchange", save);
      events.forEach(name => window.removeEventListener(name, refresh));
    };
  }, [pathname]);
  if (!paired() || !status || status === "Synced") return null;
  return <Link className="sync-warning" to="/sync">{status} · Review sync</Link>;
}

function backup() {
  const file = new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = "planner-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Sync() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const state = paired();
  useEffect(() => {
    const reload = event => { if (event.key && !paired()) window.location.reload(); };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);
  async function pair(event) {
    event.preventDefault();
    const key = event.currentTarget.elements.pairing.value.trim();
    setBusy(true);
    try {
      if (await connect(key)) window.location.replace("/");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function refresh(choice) {
    if (choice && !window.confirm("Replace the " + (choice === "local" ? "cloud" : "device") +
      " copy? Download any unsaved records first.")) return;
    setBusy(true);
    setMessage(await sync(choice));
    setBusy(false);
    window.dispatchEvent(new Event("focus"));
  }
  return (
    <PageWrapper>
      <section className="converter">
        <h1>Private sync</h1>
        {state ? (
          <>
            <p>This browser is paired. Changes sync on save, when you return and every minute while active.</p>
            <button disabled={busy} className="primary" onClick={() => refresh()}>Sync now</button>
            {message === "Conflict" && (
              <>
                <p>Both copies changed. Download this device’s records before choosing a copy. Changes won’t merge.</p>
                <button className="secondary" disabled={busy} onClick={() => refresh("remote")}>Keep cloud copy</button>
                <button className="secondary" disabled={busy} onClick={() => refresh("local")}>Keep this device’s copy</button>
              </>
            )}
            <button disabled={busy} onClick={() => {
              if (window.confirm("Remove the paired copy and key from this browser? Unsynced edits will be lost. Your original local ledger will return.")) {
                disconnect();
                window.location.replace("/");
              }
            }}>Disconnect this device</button>
          </>
        ) : (
          <>
            <p>Pair the device with your records first. Other devices open the cloud copy and keep their original records separate.</p>
            <form onSubmit={pair}>
              <label>Private pairing key
                <input type="password" autoComplete="off" name="pairing" required
                  placeholder="Paste your key" disabled={busy} />
              </label>
              <p>Only pair trusted browsers. This device will remember the key and a copy of your ledger.</p>
              <button className="primary" disabled={busy}>{busy ? "Connecting…" : "Pair this device"}</button>
            </form>
          </>
        )}
        {message && <p role="status">{message}</p>}
        <button className="secondary" onClick={backup}>Download records (.json)</button>
        <p>The download includes your profile and real transactions. Keep it private.</p>
      </section>
    </PageWrapper>
  );
}
