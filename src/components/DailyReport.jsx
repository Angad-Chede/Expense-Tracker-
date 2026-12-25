import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LuArrowUpRight, LuChevronLeft, LuChevronRight, LuEye, LuEyeOff } from "react-icons/lu";
import { dailyReport, indiaDay, reportDate } from "../utils/daily";
import { displayDate, readLedger, formatter } from "../utils/planner";
import { getUserProfile } from "../utils/expenseLogic";
import { paired } from "../utils/storage";
import PageWrapper from "./PageWrapper";
import "../assets/css/daily.css";

function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    window.addEventListener("storage", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      window.removeEventListener("storage", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

export function DailyLink() {
  const now = useClock();
  return (
    <Link className="daily-link" to="/daily">
      <span>Daily spending report</span>
      <span>
        {reportDate(now) === indiaDay(now) ? "Today" : "Yesterday"} <LuArrowUpRight />
      </span>
    </Link>
  );
}

function shiftDay(day, offset) {
  return indiaDay(Date.parse(day + "T00:00:00+05:30"), offset);
}

function Breakdown({ report, money }) {
  const [view, setView] = useState("Category");
  const breakdown = view === "Payee" ? report.merchants : report.categories;
  return (
    <section className="day-card">
      <h2>Where your money went</h2>
      <div className="tabs">
        {["Category", "Payee"].map((label) => (
          <button key={label} aria-pressed={view === label} onClick={() => setView(label)}>
            {label}
          </button>
        ))}
      </div>
      {breakdown.map((group) => (
        <div key={group.name}>
          <div className="day-line">
            <strong>{group.name}</strong>
            <strong>{money(group.amount)}</strong>
          </div>
          <p>
            {group.items.length} {group.items.length === 1 ? "payment" : "payments"} ·{" "}
            {Math.round((100 * group.amount) / report.spent)}%
          </p>
          <div className="track">
            <span style={{ width: (100 * group.amount) / report.spent + "%" }} />
          </div>
        </div>
      ))}
      {report.unknown > 0 && (
        <p>
          Other includes {report.unknown} {report.unknown === 1 ? "payment" : "payments"} without a
          specific category.
        </p>
      )}
    </section>
  );
}

export default function DailyReport() {
  const now = useClock();
  const today = indiaDay(now);
  const [selected, setSelected] = useState("");
  const [hidden, setHidden] = useState(false);
  const day = selected || reportDate(now);
  const { entries, demo } = readLedger(new Date(now));
  const money = formatter(getUserProfile().currency || "INR");
  const report = dailyReport(demo ? [] : entries, day);
  const last = !demo && entries.find((e) => e.date <= today)?.date;
  const state = paired();
  useEffect(() => {
    function hide() {
      if (document.hidden) setHidden(true);
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  return (
    <PageWrapper>
      <div className="daily">
        <div className="day-line">
          <h1>Daily spending</h1>
          <button
            className="round"
            aria-label={hidden ? "Show report" : "Hide report"}
            onClick={() => setHidden(!hidden)}
          >
            {hidden ? <LuEye /> : <LuEyeOff />}
          </button>
        </div>
        {hidden ? (
          <section className="day-card">
            <h2>Report hidden</h2>
            <button className="primary" onClick={() => setHidden(false)}>
              Show report
            </button>
          </section>
        ) : (
          <>
            <div className="day-picker">
              <button
                aria-label="Previous day"
                className="round"
                onClick={() => setSelected(shiftDay(day, -1))}
              >
                <LuChevronLeft />
              </button>
              <input
                type="date"
                aria-label="Report date"
                max={today}
                value={day}
                onChange={(e) => {
                  if (e.target.value <= today) setSelected(e.target.value);
                }}
              />
              <button
                aria-label="Next day"
                className="round"
                disabled={day >= today}
                onClick={() => setSelected(shiftDay(day, 1))}
              >
                <LuChevronRight />
              </button>
            </div>
            <div className="tabs">
              <button
                aria-pressed={selected === indiaDay(now, -1)}
                onClick={() => setSelected(indiaDay(now, -1))}
              >
                Yesterday
              </button>
              <button aria-pressed={selected === today} onClick={() => setSelected(today)}>
                Today
              </button>
              <button aria-pressed={!selected} onClick={() => setSelected("")}>
                Evening report
              </button>
            </div>
            <p>
              Evening report switches to today at 9 PM IST. Later entries update the same day’s totals.
            </p>
            <section className="day-card day-hero">
              <div className="day-line">
                <strong>{displayDate(day)}</strong>
                <span>{day === today ? "So far" : "Recorded"}</span>
              </div>
              {report.rows.length ? (
                <>
                  <div>
                    <p>
                      Spent across {report.count} {report.count === 1 ? "payment" : "payments"}
                    </p>
                    <strong className="day-total">{money(report.spent)}</strong>
                  </div>
                  {report.count > 0 && (
                    <p>
                      Most spent on <b>{report.categories[0].name}</b> ·{" "}
                      {money(report.categories[0].amount)}
                    </p>
                  )}
                  <div className="day-line">
                    <span>Money in</span>
                    <strong>{money(report.received)}</strong>
                  </div>
                </>
              ) : (
                <>
                  <h2>No payments recorded for this day</h2>
                  <p>There may be payments missing from your ledger.</p>
                  {last && (
                    <button className="secondary" onClick={() => setSelected(last)}>
                      View latest · {displayDate(last)}
                    </button>
                  )}
                </>
              )}
            </section>
            <p className="day-source">
              <strong>
                {!state ? "This browser only" : state.dirty ? "Sync pending" : "Paired ledger"}
              </strong>
              {" · "}PhonePe is not connected. Only saved entries are included.
              {!state && <Link to="/sync">Pair device</Link>}
            </p>
            {report.count > 0 && <Breakdown report={report} money={money} />}
            {report.rows.length > 0 && (
              <section className="day-card">
                <h2>Payments and receipts</h2>
                {report.rows.map((row) => (
                  <div className="day-line day-payment" key={row.income + "-" + row.index}>
                    <div>
                      <strong>{row.name}</strong>
                      <p>
                        {row.category} · {row.paymentApp || (row.bankPrint ? "Statement" : "Ledger")}
                      </p>
                    </div>
                    <strong className={row.income ? "credit" : ""}>
                      {row.income ? "+" : "−"}
                      {money(row.amount)}
                    </strong>
                  </div>
                ))}
                <p>
                  Payees come from payment descriptions. Categories are estimates. Individual products
                  and shop locations may be unavailable.
                </p>
              </section>
            )}
          </>
        )}
      </div>
    </PageWrapper>
  );
}
