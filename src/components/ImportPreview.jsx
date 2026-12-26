import { useRef, useState } from "react";
import { categories, sources, formatter, displayDate, total } from "../utils/planner";
import { commitImport } from "../utils/importLedger";

const reasons = {
  ready: "",
  duplicate: "Duplicate · blocked",
  similar: "Same day and amount · check first",
  review: "Check transfer or reversal",
};
const pageSize = 30;
export default function ImportPreview({ preview, onDone, back }) {
  const [rows, setRows] = useState(preview.rows);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [keepBalance, setKeepBalance] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const money = formatter(preview.context.currency);
  const selected = rows.filter((r) => r.selected);
  const spent = total(selected.filter((r) => !r.income));
  const received = total(selected.filter((r) => r.income));
  const duplicates = rows.filter((r) => r.status === "duplicate").length;
  const needsCheck = (r) => ["review", "similar"].includes(r.status);
  const review = rows.filter(needsCheck).length;
  const filtered = rows.filter(
    (r) => filter === "all" || (filter === "check" ? needsCheck(r) : r.status === filter),
  );
  function change(item, patch) {
    setRows((list) => list.map((r) => (r === item ? { ...r, ...patch } : r)));
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await commitImport(rows, { ...preview.context, keepBalance });
      if (!result.changed) return onDone(result);
      setRows(result.rows);
      setFilter("all");
      setPage(0);
      setError("The ledger changed during review. Check the refreshed matches before importing.");
    } catch (err) {
      setError(
        err.name === "QuotaExceededError" ? "Not enough browser storage. Try fewer rows." : err.message,
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <section className="import-card">
        <h2>Review transactions</h2>
        <p className="import-counts">
          {selected.length} selected · {duplicates} blocked · {review} to check
        </p>
        <p>
          Duplicates are blocked. Similar payments and possible transfers start unchecked. Exclude
          transfers between your own accounts. Verify amounts against the original, especially for PDFs.
        </p>
        <div className="import-grid">
          <select
            aria-label="Filter transactions"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="all">All ({rows.length})</option>
            <option value="ready">New ({rows.length - review - duplicates})</option>
            <option value="check">Check first ({review})</option>
            <option value="duplicate">Duplicates ({duplicates})</option>
          </select>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              setRows(
                rows.map((r) => ({ ...r, selected: selected.length ? false : r.status === "ready" })),
              )
            }
          >
            {selected.length ? "Clear selection" : "Select new only"}
          </button>
        </div>
        {preview.skipped.length > 0 && (
          <details>
            <summary>{preview.skipped.length} rows skipped · See why</summary>
            <div>
              {preview.skipped.map((s) => (
                <p key={s.row}>
                  Row {s.row} · {s.reason}
                </p>
              ))}
            </div>
          </details>
        )}
        {!filtered.length && <p>No transactions in this group.</p>}
        <div>
          {filtered.slice(page * pageSize, (page + 1) * pageSize).map((r) => (
            <div key={r.row} className={"import-row " + r.status}>
              <label>
                <input
                  type="checkbox"
                  checked={r.selected}
                  disabled={busy || r.status === "duplicate"}
                  onChange={(e) => change(r, { selected: e.target.checked })}
                />
                <span>
                  <strong>{r.name}</strong>
                  <small>
                    {displayDate(r.date)} · Row {r.row}
                  </small>
                  {reasons[r.status] && <small className="import-flag">{reasons[r.status]}</small>}
                </span>
              </label>
              <strong className={r.income ? "credit" : ""}>
                {r.income ? "+" : "−"}
                {money(r.amount)}
              </strong>
              <select
                aria-label={"Category for row " + r.row}
                disabled={busy || r.status === "duplicate"}
                value={r.category}
                onChange={(e) => change(r, { category: e.target.value })}
              >
                {[...new Set([...(r.income ? sources : categories),r.category])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
        {filtered.length > pageSize && (
          <div className="import-pager">
            <button
              disabled={!page}
              onClick={() => {
                setPage(page - 1);
                window.scrollTo(0, 0);
              }}
            >
              Previous
            </button>
            <span>
              {page + 1} / {Math.ceil(filtered.length / pageSize)}
            </span>
            <button
              disabled={(page + 1) * pageSize >= filtered.length}
              onClick={() => {
                setPage(page + 1);
                window.scrollTo(0, 0);
              }}
            >
              Next
            </button>
          </div>
        )}
        <button disabled={busy} onClick={back}>
          Change columns
        </button>
      </section>
      <section className="import-footer">
        {error && <p role="alert">{error}</p>}
        <label className="import-balance">
          <input type="checkbox" checked={keepBalance} disabled={busy}
            onChange={event => setKeepBalance(event.target.checked)} />
          My balance already includes these transactions. Keep it unchanged.
        </label>
        <div>
          <p>
            Expenses <strong>{money(spent)}</strong>
          </p>
          <p>
            Income <strong>{money(received)}</strong>
          </p>
        </div>
        <button disabled={!selected.length || busy} onClick={save} className="primary">
          {busy
            ? "Saving…"
            : "Import " + selected.length + (selected.length === 1 ? " transaction" : " transactions")}
        </button>
      </section>
    </>
  );
}
