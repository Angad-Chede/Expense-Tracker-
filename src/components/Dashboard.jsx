import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LuChevronLeft, LuChevronRight, LuEye, LuEyeOff, LuFileUp, LuRefreshCw } from "react-icons/lu";
import { getExpenses, getUserProfile } from "../utils/expenseLogic";
import { formatter } from "../utils/planner";
import { indiaDay } from "../utils/daily";
import { modes, move, period, periodLabel, spending } from "../utils/spending";
import "../assets/css/spending.css";
import Payments from "./Payments";

function Trend({ report, mode, today, money, select }) {
  const [point, setPoint] = useState(null);
  const { bars } = report;
  const child = mode === "Yearly" ? "Monthly" : "Daily";
  const peak = Math.max(...bars.map(b => b.amount));
  const caption = { Daily: "Last 7 days", Monthly: "By day", Yearly: "By month" }[mode];
  return (
    <div className="trend">
      <div className="stat-line">
        <h2>{caption}</h2>
        <p>{point ? periodLabel(point.date, child) + " · " + money(point.amount) : peak > 0 && "Peak " + money(peak)}</p>
      </div>
      <div className={"bars " + mode} onMouseLeave={() => setPoint(null)}>
        {bars.map((bar, i) => {
          const showLabel = mode !== "Monthly" || i === 0 || (i + 1) % 5 === 0;
          const highlight = mode === "Daily" ? i === 6 : bar.amount === peak;
          return (
            <button key={bar.date} className={highlight ? "emphasis" : ""}
              aria-label={periodLabel(bar.date, child) + ", " + money(bar.amount)}
              disabled={bar.date > today}
              onFocus={() => setPoint(bar)} onBlur={() => setPoint(null)}
              onMouseEnter={() => setPoint(bar)} onClick={() => select(child, bar.date)}>
              <span style={{ height: (bar.amount ? Math.max(2, bar.amount * 100 / peak) : 0) + "%" }} />
              <small>{showLabel ? bar.label : ""}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const palette = ["#d1f96b", "#869aff", "#ffa979", "#66d7ca", "#d7a1fa", "#a3a6ab"];

const sliceColor = index => palette[index] || "hsl(" + (index * 137.5) % 360 + " 65% 70%)";

function Split({ report, money }) {
  const [by, setBy] = useState("Category");
  const groups = by === "Category" ? report.categories : report.payees;
  let running = 0;
  const colors = groups.map((group, index) => {
    running += group.amount;
    return sliceColor(index) + " 0 " + running / report.spent * 100 + "%";
  });
  return (
    <section className="stat-panel split">
      <div className="stat-line">
        <h2>Breakdown</h2>
        <select aria-label="Group spending by" value={by} onChange={e => setBy(e.target.value)}>
          <option>Category</option><option>Payee</option>
        </select>
      </div>
      <div className="ring" aria-hidden="true"
        style={report.spent ? { background: "conic-gradient(" + colors.join(",") + ")" } : {}}>
        <div><strong>{report.count}</strong><p>{report.count === 1 ? "Payment" : "Payments"}</p></div>
      </div>
      {!groups.length && <p className="no-data">No spending recorded</p>}
      <div className="split-list">
        {groups.map((g, i) => (
          <div key={g.name} className="split-row">
            <i style={{ background: sliceColor(i) }} />
            <span>{g.name}</span><small>{Math.round(g.amount * 100 / report.spent)}%</small>
            <strong>{money(g.amount)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [mode, setMode] = useState("Daily");
  const [selected, setSelected] = useState("");
  const [hidden, setHidden] = useState(false);
  const [manage, setManage] = useState(false);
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
  const money = formatter(getUserProfile().currency || "INR");
  const rows = getExpenses();
  const report = spending(rows, day, mode, today);
  const latest = rows.reduce((last, r) => r.date <= today && r.date > last && r.amount > 0 ? r.date : last, "");
  function select(next, date) {
    setMode(next);
    setSelected(period(date, next) === period(today, next) ? "" : date);
  }
  const unit = { Daily: "day", Monthly: "month", Yearly: "year" }[mode];
  return (
    <main className="spending">
      <div className="stat-line mast">
        <h1><img alt="" src="/mark.svg" /> Spending</h1>
        <div className="stat-tools">
          <button className="round" aria-label={hidden ? "Show spending" : "Hide spending"}
            onClick={() => setHidden(!hidden)}>{hidden ? <LuEye /> : <LuEyeOff />}</button>
          <Link to="/import" className="round" title="Import statement" aria-label="Import statement"><LuFileUp /></Link>
          <Link to="/sync" className="round" title="Device sync" aria-label="Device sync"><LuRefreshCw /></Link>
        </div>
      </div>
      {hidden ? <div className="stat-panel no-data">
        <button className="primary" onClick={() => setHidden(false)}>Show spending</button>
      </div> : <>
        <div className="stat-line controls">
          <div className="stat-modes">
            {modes.map(m => <button key={m} aria-pressed={m === mode}
              onClick={() => select(m, day)}>{m}</button>)}
          </div>
          <div className="stat-line date-step">
            <button className="round" aria-label={"Previous " + unit}
              onClick={() => select(mode, move(day, mode, -1))}><LuChevronLeft /></button>
            <label>{periodLabel(day, mode)}
              <input aria-label="Choose date" type="date" max={today} value={day}
                onClick={e => {
                  if (window.top === window && e.nativeEvent.isTrusted) e.currentTarget.showPicker?.();
                }}
                onChange={e => {
                  const date = e.target.value;
                  if (date && date <= today) select(mode, date);
                }} />
            </label>
            <button className="round" aria-label={"Next " + unit} disabled={current}
              onClick={() => select(mode, move(day, mode, 1))}><LuChevronRight /></button>
          </div>
        </div>
        <div className="stat-grid">
          <section className="stat-panel main-stat">
            <div className="stat-line">
              <p>Total spent</p>
              {!current && <button className="jump" onClick={() => setSelected("")}>
                {mode === "Daily" ? "Today" : "This " + unit}</button>}
            </div>
            <strong className="spent" aria-live="polite">{money(report.spent)}</strong>
            {!report.count && <div className="stat-line empty-stat">
              {latest ? <button className="jump" onClick={() => select("Daily", latest)}>
                Latest payment · {periodLabel(latest, "Daily")}</button> :
                <Link className="jump" to="/import"><LuFileUp /> Import bank statement</Link>}
            </div>}
            <Trend key={mode + day} {...{report, mode, today, money, select}} />
          </section>
          <Split {...{report, money}} />
        </div>
        <button className="secondary manage-payments" aria-expanded={manage} onClick={()=>setManage(!manage)}>
          {manage ? "Close payments" : "View or add payments · Budget"}
        </button>
        {manage && <Payments key={mode+day} {...{day,today,mode,money,rows}} refresh={()=>setNow(Date.now())}/>}
      </>}
    </main>
  );
}
