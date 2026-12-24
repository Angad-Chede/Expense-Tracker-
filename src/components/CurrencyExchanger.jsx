import { useState } from "react";
import { LuArrowLeftRight } from "react-icons/lu";
import { convertCurrency } from "../utils/currencyAPI";
import { getUserProfile } from "../utils/expenseLogic";
import PageWrapper from "./PageWrapper";

const codes = ["USD", "INR", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY", "SGD"];

export default function CurrencyExchanger() {
  const [to, setTo] = useState(() => getUserProfile().currency);
  const [from, setFrom] = useState(to === "USD" ? "INR" : "USD");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  async function convert(event) {
    event.preventDefault();
    const value = Number(event.currentTarget.elements.amount.value);
    const manual = Number(event.currentTarget.elements.rate.value);
    setBusy(true);
    const quote = from === to ? { rate: 1 } : manual ? { rate: manual } : await convertCurrency(from, to);
    const amount = value * quote?.rate;
    setResult(
      Number.isFinite(amount)
        ? new Intl.NumberFormat("en-US", { style: "currency", currency: to }).format(amount) + " " + to + (quote.date ? " · " + quote.date : "")
        : "Rates unavailable. Enter a manual rate above.",
    );
    setBusy(false);
  }
  const options = codes.map((code) => <option key={code}>{code}</option>);
  return (
    <PageWrapper>
      <section className="converter">
        <h1>Currency converter</h1>
        <form onSubmit={convert} onChange={() => setResult("")}>
          <label>
            Amount
            <input
              name="amount"
              type="number"
              step="any"
              min="0"
              required
              placeholder="0.00"
              disabled={busy}
            />
          </label>
          <div className="fields">
            <label>
              From
              <select value={from} onChange={(e) => setFrom(e.target.value)} disabled={busy}>
                {options}
              </select>
            </label>
            <button
              type="button"
              className="round"
              aria-label="Swap currencies"
              disabled={busy}
              onClick={() => {
                setTo(from);
                setFrom(to);
                setResult("");
              }}
            >
              <LuArrowLeftRight />
            </button>
            <label>
              To
              <select value={to} onChange={(e) => setTo(e.target.value)} disabled={busy}>
                {options}
              </select>
            </label>
          </div>
          <label>
            Manual rate (optional)
            <input key={from + to} name="rate" type="number" min="0.000000001" step="any"
              disabled={busy || from === to} placeholder={to + " per " + from} />
          </label>
          <p>Leave blank for Frankfurter reference rates. Only the currency pair is sent.</p>
          <button className="primary" disabled={busy}>
            {busy ? "Converting…" : "Convert"}
          </button>
          {result && <output>{result}</output>}
        </form>
      </section>
    </PageWrapper>
  );
}
