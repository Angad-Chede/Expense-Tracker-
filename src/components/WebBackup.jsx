import { useState } from "react";
import { paired, snapshot } from "../utils/storage";
import { seal, unseal, validateWeb, restoreWeb } from "../utils/archive";

export default function WebBackup() {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function run(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const pass = form.elements.password.value;
    const file = form.elements.backup?.files[0];
    setBusy(true);
    setMessage("");
    try {
      if (file) {
        if (file.size > 8388608) throw Error("Choose a backup up to 8 MB.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const data = validateWeb(/\.json$/i.test(file.name)
          ? JSON.parse(new TextDecoder().decode(bytes)) : await unseal(bytes,pass));
        if (!window.confirm("Restore " + data.expenses.length + " expenses, " + data.incomes.length +
          " income records, balance and profile to this empty browser?")) return;
        restoreWeb(data);
        window.location.replace("/");
      } else {
        if (!pass || pass !== form.elements.repeat.value) throw Error("Enter the same password twice.");
        const bytes = await seal(validateWeb(snapshot()),pass);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
        link.download = "Web-Planner-" + new Date().toISOString().slice(0,10) + ".pln";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),2000);
        setMessage("Encrypted download started. Keep your password separately.");
      }
      form.reset();
    } catch (e) { setMessage(e instanceof SyntaxError ? "Invalid backup." : e.message); }
    finally { setBusy(false); }
  }
  return <details>
    <summary>Encrypted web backup {paired() ? "" : "& restore"}</summary>
    <form onSubmit={run}>
      <p>Keep your password safe. It cannot be reset. Pairing credentials are excluded.</p>
      {!paired() && <label>Restore an existing web backup in an empty browser, or leave blank to export.
        <input type="file" name="backup" accept=".pln,.json" disabled={busy}/>
      </label>}
      <label>Password (12–256 characters, skip for JSON)
        <input type="password" name="password" autoComplete="off" maxLength={256}/>
      </label>
      <label>Repeat password for export<input type="password" autoComplete="off" name="repeat"/></label>
      <button className="primary" disabled={busy}>{busy ? "Working…" : "Continue"}</button>
      {message && <p role="status">{message}</p>}
    </form>
    <p>Use the statement importer for Private Planner Android backups.</p>
  </details>;
}
