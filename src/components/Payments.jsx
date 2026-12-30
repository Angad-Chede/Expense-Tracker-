import { useEffect, useRef, useState } from "react";
import { LuSearch, LuX, LuUtensils, LuShoppingBag, LuCarFront, LuClapperboard, LuShoppingCart,
  LuHouse, LuReceiptText, LuHeartPulse, LuChevronRight, LuFileUp } from "react-icons/lu";
import { Link } from "react-router-dom";
import { categories, displayDate } from "../utils/planner";
import { snapshot, paired, write } from "../utils/storage";
import { period } from "../utils/spending";

const icons = {
  "Food & Dining": LuUtensils, Shopping: LuShoppingBag, Transport: LuCarFront,
  Entertainment: LuClapperboard, Groceries: LuShoppingCart, Housing: LuHouse,
  Bills: LuReceiptText, Health: LuHeartPulse,
};

export function Payments({ day, today, mode, money, rows, open }) {
  const [limit, setLimit] = useState(10);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const payments = rows.map((row,index) => ({...row,index})).filter(r => !r.income &&
    r.date?.startsWith(period(day,mode)) && r.date <= today &&
    [r.name, r.category || "Other", r.amount, r.date].some(s => String(s).toLowerCase().includes(search)))
    .sort((a,b) => b.date.localeCompare(a.date) || b.index-a.index);
  return <section id="history" className="stat-panel payment-book">
    <div className="stat-line">
      <h2>Transaction history</h2>
      <label className="searchbox"><LuSearch />
        <input type="search" placeholder="Search transactions" aria-label="Search transactions"
          value={query} onChange={e => {setQuery(e.target.value); setLimit(10);}} />
      </label>
    </div>
    {!payments.length && <div className="empty">
      <LuReceiptText />
      <p>{search ? "No matching transactions" : "No payments for this period"}</p>
      {search ? <button onClick={() => setQuery("")}>Clear search</button> :
        <Link to="/import"><LuFileUp />Import bank statement</Link>}
    </div>}
    {payments.slice(0,limit).map(r => {
      const Icon = Object.hasOwn(icons,r.category) ? icons[r.category] : LuReceiptText;
      return <button className="payment-item" key={r.index} onClick={() => open(r)}>
        <i><Icon /></i><span>{r.name}<small>{displayDate(r.date)}</small></span>
        <span className="category">{r.category || "Other"}</span>
        <strong>{money(r.amount)}</strong><LuChevronRight />
      </button>;
    })}
    {limit < payments.length && <button className="secondary" onClick={() => setLimit(limit+25)}>Show more</button>}
  </section>;
}

export function Editor({ editing, today, budget, close }) {
  const dialog = useRef(null);
  const [{key, before}] = useState(() => ({key: paired()?.key, before: JSON.stringify(snapshot())}));
  const {row, day} = editing;
  const plan = row === "budget";
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);
  function save(e) {
    e.preventDefault();
    const data = snapshot();
    if (before !== JSON.stringify(data) || key !== paired()?.key) {
      close();
      return window.alert("Records changed. Reopen this payment to review the latest copy.");
    }
    const values = new FormData(e.currentTarget);
    const amount = Number(values.get("amount"));
    let savedDate;
    if (plan) {
      data.userProfile.monthlyBudget = amount || "";
    } else if (e.nativeEvent.submitter?.value === "remove") {
      if (!window.confirm("Remove this payment from your ledger? This cannot be undone.")) return;
      data.expenses.splice(row.index,1);
    } else {
      const name = values.get("payee").trim(), date = values.get("date");
      if (!name || !date || date > today || !(amount > 0)) return window.alert("Check payee, date and amount.");
      if (data.expenses.some((x,i) => i !== row?.index && x.date === date && Number(x.amount) === amount)
        && !window.confirm("Another payment has the same date and amount. Keep both?")) return;
      const entry = {name,date,amount,category:values.get("category")};
      if (row) Object.assign(data.expenses[row.index],entry);
      else data.expenses.push({...entry,created:Date.now(),income:false});
      savedDate = date;
    }
    try {
      if (new TextEncoder().encode(JSON.stringify(data)).length > 2000000) throw Error();
      write(plan ? {userProfile:data.userProfile} : {expenses:data.expenses});
      close(savedDate);
    } catch { window.alert("Could not save. Check browser storage and the 2 MB ledger limit."); }
  }
  return <dialog ref={dialog} aria-labelledby="editor-title" onCancel={() => close()}>
    <form className="dialog-inner" onSubmit={save}>
      <div className="stat-line">
        <h2 id="editor-title">{plan ? "Monthly budget" : row ? "Edit payment" : "Add payment"}</h2>
        <button type="button" className="round" aria-label="Close" onClick={() => close()}><LuX /></button>
      </div>
      {plan ? <p>Applies to each month. Enter zero to turn it off.</p> :
        <label>Payee<input name="payee" maxLength={120} defaultValue={row?.name} placeholder="Name or merchant" required/></label>}
      <label>Amount<input name="amount" type="number" inputMode="decimal" step="0.01" min={plan ? 0 : 0.01}
        max="999999999" required defaultValue={plan ? budget || "" : row?.amount} placeholder="0.00"/></label>
      {!plan && <>
        <label>Date<input type="date" name="date" min="1900-01-01" max={today} defaultValue={row?.date || day} required/></label>
        <label>Category<select name="category" defaultValue={row?.category || "Other"}>
          {[...new Set([...categories,row?.category].filter(Boolean))].map(c => <option key={c}>{c}</option>)}
        </select></label>
      </>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => close()}>Cancel</button>
        <button className="primary">Save</button>
      </div>
      {!plan && row && <button value="remove" className="danger" formNoValidate>Remove payment</button>}
    </form>
  </dialog>;
}
