import { useState } from "react";
import { Link } from "react-router-dom";
import { suggestCategory } from "../utils/categories";
import PageWrapper from "./PageWrapper";
import { categories, sources, dateKey, readLedger, updateEntry } from "../utils/planner";
import { draftFromLink, matchingPayment, paymentEntry } from "../utils/payment";
import { paired, synchronize } from "../utils/storage";

let draft = null;
if (typeof window !== "undefined" && window.location?.pathname === "/review") {
  draft = draftFromLink(window.location.hash);
  window.history.replaceState(null, "", "/review");
}

function ReviewForm() {
  const [income, setIncome] = useState(draft?.income);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const state = paired();
  if (!draft) return <p>Open a draft from Planner Inbox on your phone.</p>;
  if (!state) return <><p>Pair this browser first, then reopen the draft in Planner Inbox.</p>
    <Link className="primary" to="/sync">Pair this browser</Link></>;
  if ((state.data.userProfile.currency || "INR") !== "INR")
    return <p>This payment is in rupees. Only INR ledgers can accept UPI drafts.</p>;
  if (done) return <p role="status">{message}</p>;
  const match = matchingPayment(readLedger(new Date()).entries, draft);
  if (match === "saved") return <p>This draft is already in the ledger. You can remove it from Planner Inbox.</p>;

  async function approve(event) {
    event.preventDefault();
    const entry = paymentEntry(new FormData(event.currentTarget), draft);
    if (!entry) return setMessage("Check the name, date and amount.");
    setBusy(true);
    try {
      if (await synchronize() !== "Synced") {
        setMessage("Resolve the sync conflict in Private sync before saving.");
        return;
      }
      if ((paired()?.data.userProfile.currency || "INR") !== "INR") return;
      const result = matchingPayment(readLedger(new Date()).entries, { ...entry, id: draft.id });
      if (result === "saved") return;
      if (result === "possible" && !window.confirm("A payment with the same date, direction and amount exists. Save another?")) return;
      updateEntry(null, entry);
      setDone(true);
      setMessage("Saved on this phone. Check Private sync for upload status.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p>{draft.source} · Check the payment against your app. A notification is not proof of payment. Skip self-transfers and refunds.</p>
    {match === "possible" && <p className="auth-error">A similar payment is already recorded.</p>}
    <form onSubmit={approve}>
      <label>Direction<select name="type" value={income ? "income" : "expense"}
        onChange={event => setIncome(event.target.value === "income")}>
        <option value="expense">Expense</option><option value="income">Income</option>
      </select></label>
      <label>Amount (₹)<input required name="amount" type="number" min="0.01" step="0.01"
        max="10000000" defaultValue={draft.amount} /></label>
      <label>{income ? "Received from" : "Paid to"}<input name="name" maxLength={65} required
        defaultValue={draft.name || draft.source} /></label>
      <label>Category<select key={String(income)} name="category" defaultValue={suggestCategory(draft.name, income)}>
        {(income ? sources : categories).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Payment date<input name="date" type="date" min="2000-01-01" required
        max={dateKey(new Date())} defaultValue={draft.date} /></label>
      <button className="primary" disabled={busy}>{busy ? "Checking ledger…" : "Approve and save"}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </>;
}

export default function Review() {
  return <PageWrapper>
    <section className="converter">
      <h1>Review payment</h1>
      <ReviewForm />
      <Link to="/sync">Private sync</Link>
    </section>
  </PageWrapper>;
}
