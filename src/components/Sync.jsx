import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import PageWrapper from "./PageWrapper";
import WebBackup from "./WebBackup";
import { connect, disconnect, paired, snapshot, synchronize } from "../utils/storage";

let pending;
let invitation = "";
if (typeof window !== "undefined" && window.location?.pathname === "/sync" &&
    window.location.hash.startsWith("#pair=")) {
  invitation = window.location.hash.slice(6);
  window.history.replaceState(null, "", "/sync");
}

async function pairingRequest(action, invite) {
  const headers = { "Content-Type": "application/json" };
  if (action === "invite") headers.Authorization = "Bearer " + paired().key;
  const response = await fetch("/api/ledger", {
    method: "POST", headers, body: JSON.stringify({ action, invite }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if ([410, 409].includes(response.status)) throw Error("Code expired or used. Generate a new QR code.");
  if (!response.ok) throw Error("Pairing unavailable. Check your connection and try a new code.");
  return response.json();
}

function PhoneCode({ hide, url }) {
  const [seconds, setSeconds] = useState(120);
  useEffect(() => {
    const end = Date.now() + 120000;
    const id = setInterval(() => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="phone-code">
      {seconds > 0 ? (
        <>
          <QRCodeSVG value={url} size={256} marginSize={4} level="M" title="Private pairing QR code" />
          <p>Scan with your phone camera and tap Pair this device. Anyone with this code can access your records.</p>
          <strong>Single use · {seconds}s left</strong>
        </>
      ) : <p>Code expired. Close and generate a new one.</p>}
      <button onClick={hide}>Close</button>
    </div>
  );
}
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
    let lastActive = Date.now();
    function activity() {
      const now = Date.now();
      if (now - lastActive > 240000) refresh();
      lastActive = now;
    }
    const timer = setInterval(() => {
      if (Date.now() - lastActive < 240000) refresh();
    }, 60000);
    const interactions = ["pointerdown", "keydown", "scroll", "focus"];
    interactions.forEach(name => window.addEventListener(name, activity));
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
      interactions.forEach(name => window.removeEventListener(name, activity));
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
  const [url, setUrl] = useState("");
  const [scanned, setScanned] = useState(invitation);
  async function showCode() {
    setBusy(true);
    try {
      const result = await sync();
      setMessage(result);
      if (result !== "Synced") return;
      const { invite } = await pairingRequest("invite");
      setUrl(window.location.origin + "/sync#pair=" + invite);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const reload = event => { if (event.key && !paired()) window.location.reload(); };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);
  async function pair(event) {
    event.preventDefault();
    const manual = event.currentTarget.elements.pairing?.value.trim();
    setBusy(true);
    try {
      const key = scanned ? (await pairingRequest("redeem", scanned)).key : manual;
      if (await connect(key)) window.location.replace("/sync");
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
            {url ? <PhoneCode url={url} hide={() => setUrl("")} /> :
              <button disabled={busy} className="secondary" onClick={showCode}>Pair phone with QR code</button>}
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
              {scanned ? <p>Pair this browser only if you opened this code from your own trusted device.</p> :
              <label>Private pairing key
                <input type="password" autoComplete="off" name="pairing" required
                  placeholder="Paste your key" disabled={busy} />
              </label>}
              <p>Only pair trusted browsers. This device will remember the key and a copy of your ledger.</p>
              <button className="primary" disabled={busy}>{busy ? "Connecting…" : "Pair this device"}</button>
            </form>
            {scanned && <button onClick={() => { invitation = ""; setScanned(""); }}>Use a key instead</button>}
          </>
        )}
        {message && <p role="status">{message}</p>}
        <WebBackup />
        <button className="secondary" onClick={backup}>Download unencrypted records (.json)</button>
        <p>The download includes your profile and real transactions. Keep it private.</p>
      </section>
    </PageWrapper>
  );
}
