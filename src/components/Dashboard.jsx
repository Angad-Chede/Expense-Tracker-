import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  LuCalendarDays, LuChevronLeft, LuChevronRight, LuEye, LuEyeOff, LuFileUp, LuPlus, LuRefreshCw,
  LuTarget, LuHouse, LuChartSpline, LuChartPie, LuReceiptText,
} from "react-icons/lu";
import { getExpenses, getUserProfile } from "../utils/expenseLogic";
import { formatter, total } from "../utils/planner";
import { indiaDay } from "../utils/daily";
import { modes, move, period, periodLabel, spending } from "../utils/spending";
import CardArt from "./CardArt";
import { Trend, Split } from "./Charts";
import { Payments, Editor } from "./Payments";

const sections = [
  ["overview", "Overview", <LuHouse />], ["trend", "Spending trend", <LuChartSpline />],
  ["breakdown", "Breakdown", <LuChartPie />], ["history", "Transaction history", <LuReceiptText />],
];

function Dock() {
  const [active, setActive] = useState("overview");
  useEffect(() => {
    function update() {
      const last = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const visible = sections.filter(([id]) => document.getElementById(id)?.getBoundingClientRect().top < window.innerHeight * .34);
      setActive(window.scrollY < 12 ? "overview" : last ? "history" : visible.at(-1)?.[0] || "overview");
    }
    update();
    window.addEventListener("scroll", update, {passive: true});
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <nav aria-label="Spending sections" className="dock">
    {sections.map(([id, title, icon]) => <a key={id} href={"#" + id} aria-label={title}
      aria-current={active === id ? "location" : undefined}>{icon}</a>)}
  </nav>;
}

function DateStep({ day, today, mode, select }) {
  const current = period(day, mode) === period(today, mode);
  const unit = { Daily: "day", Monthly: "month", Yearly: "year" }[mode];
  return <div className="date-step">
    <button aria-label={"Previous " + unit} disabled={move(day,mode,-1) < "1900-01-01"}
      onClick={() => select(mode, move(day, mode, -1))}><LuChevronLeft /></button>
    <label><LuCalendarDays />{periodLabel(day, mode)}
      <input aria-label="Choose date" type="date" min="1900-01-01" max={today} value={day}
        onClick={e => {
          if (window.top === window && e.nativeEvent.isTrusted) e.currentTarget.showPicker?.();
        }}
        onChange={e => {
          const date = e.target.value;
          if (date && date >= "1900-01-01" && date <= today) select(mode, date);
        }} />
    </label>
    <button aria-label={"Next " + unit} disabled={current}
      onClick={() => select(mode, move(day, mode, 1))}><LuChevronRight /></button>
  </div>;
}

export default function Dashboard() {
  const [mode, setMode] = useState("Monthly");
  const [selected, setSelected] = useState("");
  const [hidden, setHidden] = useState(false);
  const [editing, setEditing] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const visibility = () => document.hidden ? setHidden(true) : refresh();
    const timer = setInterval(refresh, 30000);
    const events = ["focus", "storage", "ledgerchange"];
    events.forEach(event => window.addEventListener(event, refresh));
    document.addEventListener("visibilitychange", visibility);
    return () => {
      events.forEach(event => window.removeEventListener(event, refresh));
      document.removeEventListener("visibilitychange", visibility);
      clearInterval(timer);
    };
  }, []);
  const today = indiaDay(now);
  const day = selected || today;
  const current = period(day, mode) === period(today, mode);
  const profile = getUserProfile();
  const currency = profile.currency || "INR";
  const money = formatter(currency);
  const rows = getExpenses();
  const report = spending(rows, day, mode, today);
  const budget = Number(profile.monthlyBudget) || 0;
  const month = day.slice(0, 7);
  const monthlySpend = total(rows.filter(r => !r.income && r.date?.startsWith(month) && r.date <= today));
  const latest = rows.reduce((last, r) => !r.income && r.date <= today && r.date > last && r.amount > 0 ? r.date : last, "");
  const amount = formatter(currency, 2)(report.spent);
  function select(next, date) {
    setMode(next);
    setSelected(period(date, next) === period(today, next) ? "" : date);
  }
  function open(row) {
    setEditing({row, day});
  }
  return <main className="spending" id="overview">
    <header className="mast">
      <h1><img alt="" src="/mark.svg" />Expense Planner</h1>
      <div className="stat-modes" role="group" aria-label="Report period">
        {modes.map(m => <button key={m} aria-pressed={m === mode}
          onClick={() => select(m, day)}>{m}</button>)}
      </div>
      <div className="stat-tools">
        <Link to="/import" className="secondary" title="Import bank statement" aria-label="Import bank statement">
          <LuFileUp /><span>Import statement</span>
        </Link>
        <Link to="/sync" className="round" title="Device sync" aria-label="Device sync"><LuRefreshCw /></Link>
      </div>
    </header>
    <section className={"hero" + (!hidden && amount.length > 11 ? " large-amount" : "")}>
      <div className="summary">
        <h2>Total spent
          <button className="privacy" aria-label={hidden ? "Show spending" : "Hide spending"}
            onClick={() => setHidden(!hidden)}>{hidden ? <LuEyeOff /> : <LuEye />}</button>
        </h2>
        <strong className="spent" aria-live="polite" style={{"--chars": hidden ? 8 : Math.max(8, amount.length)}}>
          {hidden ? "••••" : amount}
        </strong>
        <div className="context">
          {!hidden && <span><i aria-hidden="true">✦</i>{report.count} {report.count === 1 ? "payment" : "payments"}</span>}
          <DateStep {...{day, today, mode, select}} />
        </div>
      </div>
      <CardArt />
      <div className="quick">
        {hidden ? <button className="primary" onClick={() => setHidden(false)}><LuEye />Show spending</button> : <>
          <button className="primary" onClick={() => open(null)}><LuPlus />Add payment</button>
          <button className="primary blue" onClick={() => open("budget")}><LuTarget />{budget ? "Edit" : "Set"} budget</button>
        </>}
      </div>
    </section>
    {!hidden && <>
      {(!current || (!report.count && latest && !latest.startsWith(period(day, mode)))) &&
        <div className="jumps">
          {!current && <button onClick={() => setSelected("")}>Back to {mode === "Daily" ? "today" : mode === "Monthly" ? "this month" : "this year"}</button>}
          {!report.count && latest && <button onClick={() => select("Daily", latest)}>Latest payment · {periodLabel(latest,"Daily")}</button>}
        </div>}
      {budget > 0 && <div className="budget-strip">
        <LuTarget /><span>Monthly budget</span>
        {mode !== "Yearly" && <progress max={budget} value={Math.min(budget,monthlySpend)} aria-label="Monthly spending"/>}
        <strong>{mode === "Yearly" ? money(budget) + " per month" :
          money(Math.abs(budget-monthlySpend)) + (monthlySpend > budget ? " over" : " left") + " of " + money(budget)}</strong>
      </div>}
      <div className="stat-grid">
        <Trend key={mode + day} {...{report, mode, today, money, select}} preview={!latest && current} />
        <Split {...{report, money}} />
      </div>
      <Payments key={mode+day} {...{day, today, mode, money, rows, open}} />
      <Dock />
    </>}
    {editing && <Editor {...{editing, budget, today}} close={date => {
      setEditing(null);
      setNow(Date.now());
      if (date) select(mode, date);
    }}/>}
  </main>;
}
