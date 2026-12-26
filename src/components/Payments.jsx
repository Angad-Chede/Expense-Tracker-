import { useRef, useState } from "react";
import { categories, displayDate, total } from "../utils/planner";
import { snapshot, paired, write } from "../utils/storage";
import { period } from "../utils/spending";

export default function Payments({day,today,mode,money,rows,refresh}) {
  const [editing,setEditing] = useState(null);
  const [limit,setLimit] = useState(10);
  const dialog = useRef(null);
  const month = day.slice(0,7);
  const budget = Number(snapshot().userProfile.monthlyBudget) || 0;
  const spent = total(rows.filter(r => !r.income && r.date?.startsWith(month) && r.date<=today));
  const payments = rows.map((row,index)=>({...row,index})).filter(r=>!r.income &&
    r.date?.startsWith(period(day,mode)) && r.date<=today)
    .sort((a,b)=>b.date.localeCompare(a.date) || b.index-a.index);
  function open(row) {
    setEditing({row, key:paired()?.key, before:JSON.stringify(snapshot())});
    dialog.current.showModal();
  }
  function save(e) {
    e.preventDefault();
    const data = snapshot();
    const {row,before,key} = editing;
    if (before!==JSON.stringify(data) || key!==paired()?.key) {
      dialog.current.close();
      refresh();
      return window.alert("Records changed. Reopen this payment to review the latest copy.");
    }
    const values = new FormData(e.currentTarget);
    const amount = Number(values.get("amount"));
    if (row==="budget") {
      data.userProfile.monthlyBudget = amount || "";
    } else if (e.nativeEvent.submitter?.value==="remove") {
      if (!window.confirm("Remove this payment from your ledger? This cannot be undone.")) return;
      data.expenses.splice(row.index,1);
    } else {
      const name = values.get("payee").trim(), date = values.get("date");
      if (!name || !date || date>today || !(amount>0)) return window.alert("Check payee, date and amount.");
      if (data.expenses.some((x,i)=>i!==row?.index && x.date===date && Number(x.amount)===amount)
        && !window.confirm("Another payment has the same date and amount. Keep both?")) return;
      const entry = {name,date,amount,category:values.get("category")};
      if (row) Object.assign(data.expenses[row.index],entry);
      else data.expenses.push({...entry,created:Date.now(),income:false});
    }
    try {
      if (new TextEncoder().encode(JSON.stringify(data)).length>2000000) throw Error();
      write(row==="budget" ? {userProfile:data.userProfile} : {expenses:data.expenses});
      dialog.current.close();
      refresh();
    } catch { window.alert("Could not save. Check browser storage and the 2 MB ledger limit."); }
  }
  const item = editing?.row;
  const plan = item==="budget";
  return <section className="stat-panel payment-book">
    <div className="stat-line">
      <div><strong>Monthly budget</strong>
        {budget>0 && <p>{mode==="Yearly" ? money(budget)+" per month" :
          money(Math.abs(budget-spent)) + (spent>budget ? " over" : " left") + " of " + money(budget)}</p>}
      </div>
      <button className="secondary" onClick={()=>open("budget")}>{budget ? "Edit budget" : "Set budget"}</button>
    </div>
    {budget>0 && mode!=="Yearly" && <progress max={budget} value={Math.min(budget,spent)} aria-label="Monthly spending"/>}
    <div className="stat-line"><h2>Payments</h2>
      <button className="primary" onClick={()=>open(null)}>+ Add payment</button>
    </div>
    {!payments.length && <p>No expenses recorded for this period.</p>}
    {payments.slice(0,limit).map(r=><button className="stat-line payment-item" key={r.index} onClick={()=>open(r)}>
      <span>{r.name}<small>{displayDate(r.date)} · {r.category || "Other"}</small></span>
      <strong>{money(r.amount)}</strong>
    </button>)}
    {limit<payments.length && <button className="secondary" onClick={()=>setLimit(limit+25)}>Show more</button>}
    <dialog ref={dialog} onClose={()=>setEditing(null)}>
      {editing && <form className="dialog-inner" onSubmit={save}>
        <h2>{plan ? "Monthly budget" : item ? "Edit payment" : "Add payment"}</h2>
        {plan ? <p>Applies to each month. Enter zero to turn it off.</p> :
          <label>Payee<input name="payee" maxLength={120} defaultValue={item?.name} required/></label>}
        <label>Amount<input name="amount" type="number" step="0.01" min={plan ? 0 : 0.01} max="999999999" required
          defaultValue={plan ? budget || "" : item?.amount}/></label>
        {!plan && <>
          <label>Date<input type="date" name="date" min="1900-01-01" max={today} defaultValue={item?.date || day} required/></label>
          <label>Category<select name="category" defaultValue={item?.category || "Other"}>
            {[...new Set([...categories,item?.category].filter(Boolean))].map(c=><option key={c}>{c}</option>)}
          </select></label>
        </>}
        <button className="primary">Save</button>
        <button type="button" className="secondary" onClick={()=>dialog.current.close()}>Cancel</button>
        {!plan && item && <button value="remove" formNoValidate>Remove payment</button>}
      </form>}
    </dialog>
  </section>;
}
