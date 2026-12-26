import { useState } from "react";
import { Link } from "react-router-dom";
import { LuCheck, LuFileUp, LuLockKeyhole, LuArrowRight, LuX } from "react-icons/lu";
import PageWrapper from "./PageWrapper";
import ImportPreview from "./ImportPreview";
import { readStatement } from "../utils/statementFiles";
import { columns, parseRows } from "../utils/statement";
import { compare, identify } from "../utils/importLedger";
import { phoneRows, unseal } from "../utils/archive";
import { formatter } from "../utils/planner";
import { getUserProfile } from "../utils/expenseLogic";
import { paired, synchronize } from "../utils/storage";
import "../assets/css/import.css";

const labels = {
  date: "Transaction date",
  name: "Description",
  debit: "Debit / withdrawal",
  credit: "Credit / deposit",
  type: "Debit or credit indicator",
  amount: "Amount",
  reference: "Transaction ID / UTR",
  status: "Payment status",
  currency: "Currency",
};
const cell = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").trim());
const jump = () => window.scrollTo(0, 0);

function FilePicker({ onLoad }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const password = event.currentTarget.elements.password;
    try {
      if (/\.pln$/i.test(file.name)) {
        if (file.size > 8388608) throw Error("Choose a backup up to 8 MB.");
        const currency = getUserProfile().currency;
        const key = paired()?.key ?? null;
        const data = await unseal(new Uint8Array(await file.arrayBuffer()), password.value);
        const {rows, skipped} = phoneRows(data, currency);
        const identified = await identify(rows);
        onLoad({ name:file.name, phone:{ rows:compare(identified), skipped, context:{key,currency} } });
        return;
      }
      const tables = await readStatement(file, password?.value);
      onLoad({ tables, name: file.name });
    } catch (err) {
      if (err.name === "PasswordException") {
        setLocked(true);
        setError(
          locked
            ? "Incorrect password. Try again."
            : "Enter the PDF password to read it on this device.",
        );
      } else
        setError(err.message?.length < 160 ? err.message : "Couldn’t read the file. Try CSV or XLSX.");
    } finally {
      if (password) password.value = "";
      setBusy(false);
    }
  }
  return (
    <>
      <form className="import-card" onSubmit={submit}>
        <label className="file-zone">
          <LuFileUp />
          <strong>{file ? file.name : "Choose a statement or Android backup"}</strong>
          <span>Private Planner · encrypted .pln file</span>
          <span>CSV, TSV, XLSX or text PDF · Up to 10 MB</span>
          <input
            type="file"
            aria-label="Choose statement"
            disabled={busy}
            accept=".csv,.tsv,.txt,.xlsx,.pdf,.pln"
            onChange={(e) => {
              setFile(e.target.files[0]);
              setError("");
              setLocked(/\.pln$/i.test(e.target.files[0]?.name));
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {locked && (
          <label>
            {/\.pln$/i.test(file?.name) ? "Android backup password" : "PDF password"}
            <input type="password" name="password" autoComplete="off" required />
          </label>
        )}
        <p className="import-privacy">
          <LuLockKeyhole />
          The file stays on this device. Only approved transactions enter your ledger and sync to paired
          devices.
        </p>
        <button className="primary" disabled={!file || busy}>
          {busy ? "Reading…" : /\.pln$/i.test(file?.name) ? "Preview payments" : "Check columns"} <LuArrowRight />
        </button>
      </form>
      <section className="import-card">
        <h2>Getting your statement</h2>
        <p>
          In your banking app, open account statements and export the dates you want. CSV or Excel works
          best. Scanned PDFs aren’t supported.
        </p>
        <p>
          Include dates, descriptions and debit and credit amounts, or one signed amount. Keep
          transaction IDs for better duplicate detection.
        </p>
        <a className="text-action" href="/statement-template.csv" download>
          Download CSV example <LuArrowRight />
        </a>
      </section>
    </>
  );
}

function Mapping({ file, onPreview, currency }) {
  const [sheet, setSheet] = useState(0);
  const [index, setIndex] = useState(file.tables[0].index);
  const rows = file.tables[sheet].rows;
  const [map, setMap] = useState(() => columns(rows[index]));
  const [order, setOrder] = useState("dmy");
  const [split, setSplit] = useState(map.debit != null || map.credit != null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [positive, setPositive] = useState("credit");
  function changeHeader(tab, line) {
    const detected = columns(file.tables[tab].rows[line]);
    setSheet(tab);
    setIndex(line);
    setMap(detected);
    setSplit(detected.debit != null || detected.credit != null);
    setError("");
  }
  const keys = [
    "date",
    "name",
    ...(split ? ["debit", "credit"] : ["amount", "type"]),
    "reference",
    "status",
    "currency",
  ];
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const selected = Object.fromEntries(keys.map((key) => [key, map[key]]));
      const parsed = parseRows(
        { rows, index },
        selected,
        order,
        currency,
        undefined,
        positive === "expense",
      );
      if (!parsed.rows.length)
        throw Error(
          "No usable transactions. " +
            (parsed.skipped[0]?.reason || "Check the heading row") +
            ". Check the columns or try another export.",
        );
      const identified = await identify(parsed.rows);
      if (paired() && (await synchronize()) !== "Synced")
        throw Error("Resolve the conflict in Private sync first.");
      if (currency !== getUserProfile().currency) throw Error("Currency changed. Reload the page.");
      onPreview({
        rows: compare(identified),
        skipped: parsed.skipped,
        context: { key: paired()?.key ?? null, currency },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="import-card" onSubmit={submit}>
      <h2>Check column matches</h2>
      <p>
        Use a statement in {currency}. Check the examples below each field. No currency conversion is
        applied.
      </p>
      {file.tables.length > 1 && (
        <label>
          Worksheet
          <select
            value={sheet}
            onChange={(e) => changeHeader(+e.target.value, file.tables[+e.target.value].index)}
          >
            {file.tables.map((t, i) => (
              <option key={i} value={i}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="import-grid">
        <label>
          Heading row
          <select value={index} onChange={(e) => changeHeader(sheet, +e.target.value)}>
            {rows.slice(0, 100).map((row, i) => (
              <option value={i} key={i}>
                {i + 1} · {row.map(cell).join(" / ").slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date format
          <select value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="dmy">Day / Month / Year</option>
            <option value="mdy">Month / Day / Year</option>
          </select>
        </label>
      </div>
      <div className="tabs">
        <button type="button" aria-pressed={split} onClick={() => setSplit(true)}>
          Debit & credit
        </button>
        <button type="button" aria-pressed={!split} onClick={() => setSplit(false)}>
          One amount
        </button>
      </div>
      <div className="import-grid">
        {keys.map((key) => (
          <label key={key}>
            {labels[key]}
            <select
              value={map[key] ?? ""}
              onChange={(e) =>
                setMap({ ...map, [key]: e.target.value === "" ? undefined : +e.target.value })
              }
            >
              <option value="">Not mapped</option>
              {Array.from(rows[index], (v, i) => (
                <option key={i} value={i}>
                  {cell(v) || "Column " + (i + 1)}
                </option>
              ))}
            </select>
            <small>
              {map[key] == null
                ? ""
                : cell(
                    rows.slice(index + 1, index + 10).find((row) => cell(row[map[key]]))?.[map[key]],
                  ).slice(0, 60)}
            </small>
          </label>
        ))}
        {!split && (
          <label>
            Positive amounts without a direction
            <select value={positive} onChange={(e) => setPositive(e.target.value)}>
              <option value="credit">Income</option>
              <option value="expense">Expense</option>
            </select>
          </label>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        {busy ? "Checking…" : "Preview transactions"} <LuArrowRight />
      </button>
    </form>
  );
}

export default function StatementImport() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState("");
  const currency = getUserProfile().currency;
  const money = formatter(currency);
  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setUndoError("");
    jump();
  }
  async function undo() {
    if (!window.confirm("Remove the transactions just imported and restore the previous balance?"))
      return;
    setUndoing(true);
    try {
      const status = await result.undo();
      setResult({ status });
    } catch (err) {
      setUndoError(err.message);
    } finally {
      setUndoing(false);
    }
  }
  return (
    <PageWrapper>
      <div className="statement">
        <h1>Import bank statement</h1>
        {result ? (
          <div className="import-card import-success">
            <LuCheck />
            {result.undo ? (
              <>
                <h2>
                  {result.count} {result.count === 1 ? "transaction" : "transactions"} added
                </h2>
                <p>
                  Expenses {money(result.spent)} · Income {money(result.received)}
                </p>
              </>
            ) : (
              <h2>Import undone</h2>
            )}
            {result.status === "Synced" ? (
              <p>Synced with your private ledger.</p>
            ) : (
              <p>
                Saved in this browser.{" "}
                <Link className="text-action" to="/sync">
                  {result.status === "Local only" ? "Set up sync" : "Check sync before importing again"}
                </Link>
              </p>
            )}
            <Link className="primary" to="/">
              View dashboard
            </Link>
            <button disabled={undoing} onClick={reset}>
              Import another file
            </button>
            {result.undo && (
              <button className="secondary" disabled={undoing} onClick={undo}>
                Undo this import
              </button>
            )}
            {undoError && <p role="alert">{undoError}</p>}
          </div>
        ) : !file ? (
          <FilePicker
            onLoad={(data) => {
              setFile(data);
              if (data.phone) setPreview(data.phone);
              jump();
            }}
          />
        ) : (
          <>
            <div className="import-file">
              <span>{file.name}</span>
              <button onClick={reset} aria-label="Choose another file">
                <LuX />
              </button>
            </div>
            {!file.phone && <div hidden={!!preview}>
              <Mapping
                file={file}
                currency={currency}
                onPreview={(data) => {
                  setPreview(data);
                  jump();
                }}
              />
            </div>}
            {preview && (
              <ImportPreview
                preview={preview}
                back={() => {
                  if (file.phone) reset();
                  else setPreview(null);
                  jump();
                }}
                onDone={(value) => {
                  reset();
                  setResult(value);
                }}
              />
            )}
          </>
        )}
      </div>
    </PageWrapper>
  );
}
