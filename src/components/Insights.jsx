import { useRef, useState } from "react";
import {
  LuArrowUpRight,
  LuArrowDownRight,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuPencil,
  LuArrowRight,
} from "react-icons/lu";
import { dateKey, displayDate, overview, shift, total } from "../utils/planner";

function Sparkline({ points, color, id, money, title }) {
  const [hover, setHover] = useState(null);
  const values = points.map((p) => p.value);
  const min = Math.min(...values),
    max = Math.max(...values);
  const active = hover ?? values.indexOf(max);
  const coords = values.map((v, i) => [
    (i * 200) / (values.length - 1),
    max === min ? 64 : 91 - (65 * (v - min)) / (max - min),
  ]);
  const path = coords.reduce((line, [x, y], i) => {
    if (!i) return "M0 " + y;
    const [px, py] = coords[i - 1];
    const width = (x - px) * 0.43;
    const slope = (j) => {
      const up = coords[j]?.[1] - coords[j - 1]?.[1],
        down = coords[j + 1]?.[1] - coords[j]?.[1];
      return up * down > 0 ? Math.sign(up) * Math.min(Math.abs(up), Math.abs(down)) * 0.55 : 0;
    };
    return (
      line +
      " C" +
      (px + width) +
      " " +
      (py + slope(i - 1)) +
      " " +
      (x - width) +
      " " +
      (y - slope(i)) +
      " " +
      x +
      " " +
      y
    );
  }, "");
  const [x, y] = coords[active] || coords[0];
  const point = points[active] || points[0];
  return (
    <div
      className="spark"
      style={{ "--ink": color }}
      role="slider"
      tabIndex="0"
      aria-label={title + " trend"}
      aria-valuemin="0"
      aria-valuemax={points.length - 1}
      aria-valuenow={active}
      aria-valuetext={point.label + " " + money(point.value)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setHover(Math.min(active + 1, values.length - 1));
        if (e.key === "ArrowLeft") setHover(Math.max(0, active - 1));
        if (e.key === "Escape") setHover(null);
      }}
      onBlur={() => setHover(null)}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setHover(
          Math.min(
            points.length - 1,
            Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * (points.length - 1))),
          ),
        );
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg viewBox="0 0 200 110" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".24" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path + " L200 110 H0 Z"} fill={"url(#" + id + ")"} />
        <path
          d={path}
          vectorEffect="non-scaling-stroke"
          fill="none"
          stroke={color}
          strokeWidth="2.25"
          strokeLinecap="round"
        />
        <path
          d={"M" + x + " " + y + " V108"}
          stroke={color}
          opacity=".85"
          strokeDasharray="2 4"
          strokeWidth="1.3"
        />
      </svg>
      <i style={{ left: x / 2 + "%", top: y / 1.1 + "%" }} />
      <span
        style={{
          left: hover === null ? "clamp(30px, " + x / 2 + "%, 100% - 30px)" : "50%",
          top: y / 1.1 + "%",
        }}
      >
        {hover !== null && point.label + " · "}
        {money(point.value)}
      </span>
    </div>
  );
}

const metrics = ["Total balance", "Income", "Expenses"];
const colors = ["#d1f96b", "#9a9aff", "#ffab70"];
export function Overview({ ledger, today, money }) {
  const [days, setDays] = useState(30);
  const stats = overview(ledger, today, days);
  return (
    <section className="panel overview">
      <div className="panel-title">
        <h2>Financial overview</h2>
        <label className="period">
          Last {days} days <LuChevronDown />
          <select
            aria-label="Overview period"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 30, 90].map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="metrics">
        {stats.map(({ value, before, points }, i) => {
          const change = before ? ((value - before) / Math.abs(before)) * 100 : 0;
          return (
            <div className="metric" key={i}>
              <Sparkline
                key={days}
                id={"fill" + i}
                color={colors[i]}
                points={points}
                title={metrics[i]}
                money={money}
              />
              <div className="metric-data">
                <h3>{metrics[i]}</h3>
                <strong className={money(value).length > 9 ? "long" : ""}>{money(value)}</strong>
                <div className="change">
                  {before !== 0 ? (
                    <>
                      <b className={change < 0 !== (i === 2) ? "negative" : "positive"}>
                        {change < 0 ? <LuArrowDownRight /> : <LuArrowUpRight />}
                        {Math.abs(change).toFixed(1)}%
                      </b>{" "}
                      {i === 0 ? "in " + days + " days" : "vs prior period"}
                    </>
                  ) : i === 0 ? (
                    "Available now"
                  ) : (
                    "Last " + days + " days"
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Calendar({ today, entries, onDay, money }) {
  const [offset, setOffset] = useState(0);
  const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const start = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Math.ceil((count + start) / 7) * 7;
  const amounts = new Map();
  entries
    .filter((e) => !e.income)
    .forEach((e) => amounts.set(e.date, (amounts.get(e.date) || 0) + Number(e.amount)));
  return (
    <section className="panel calendar">
      <div className="panel-title">
        <h2>Spending calendar</h2>
        <div className="month">
          <button aria-label="Previous month" onClick={() => setOffset(offset - 1)}>
            <LuChevronLeft />
          </button>
          <button title="Go to current month" onClick={() => setOffset(0)}>
            {month.toLocaleString("en-US", {
              month: offset ? "short" : "long",
              year: offset ? "2-digit" : undefined,
            })}
          </button>
          <button aria-label="Next month" onClick={() => setOffset(offset + 1)}>
            <LuChevronRight />
          </button>
        </div>
      </div>
      <div className={"month-grid " + (days > 35 ? "six" : "")}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = shift(month, i - start);
          const key = dateKey(date);
          const out = i < start || i >= start + count;
          const expense = amounts.get(key);
          const label =
            displayDate(key) + (expense ? ", " + money(expense) + " spent" : ", no spending");
          return (
            <button
              key={key}
              aria-label={label}
              title={label}
              aria-current={key === dateKey(today) ? "date" : undefined}
              className={(out ? "outside " : "") + (expense && !out ? "has-spend" : "")}
              onClick={() => onDay(key)}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function SetBudgetButton({ onEdit }) {
  const drag = useRef(null);
  const moved = useRef(false);
  const [offset, setOffset] = useState(null);

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const button = event.currentTarget;
    button.setPointerCapture(event.pointerId);
    moved.current = false;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      travel: button.clientWidth - button.clientHeight,
    };
  }

  function move(event) {
    if (drag.current?.id !== event.pointerId) return;
    const dx = event.clientX - drag.current.x;
    if (Math.abs(dx) > 6) moved.current = true;
    if (moved.current) setOffset(Math.max(0, Math.min(dx, drag.current.travel)));
  }

  function finish(event) {
    if (drag.current?.id !== event.pointerId) return;
    const { x, travel } = drag.current;
    drag.current = null;
    setOffset(null);
    if (event.type === "pointerup" && moved.current && event.clientX - x >= travel * 0.8) {
      onEdit();
    }
  }

  return (
    <button
      type="button"
      className="budget-set"
      aria-label="Set budget"
      aria-haspopup="dialog"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClick={(event) => {
        // A completed or abandoned drag can also generate a click.
        if (!moved.current || event.detail === 0) onEdit();
      }}
    >
      <span aria-hidden="true" style={{ transform: "translateX(" + (offset ?? 0) + "px)" }}>
        <LuArrowRight />
      </span>
      Set
    </button>
  );
}

export function Budget({ ledger, today, money, onEdit }) {
  const { budget, entries } = ledger;
  const spent = total(entries.filter((e) => !e.income && e.date.startsWith(dateKey(today).slice(0, 7))));
  const pct = budget ? Math.round((spent / budget) * 100) : 0;
  const exceeded = budget && spent > budget;
  return (
    <section className="panel budget">
      <div className="panel-title">
        <h2>Monthly budget</h2>
        <button className="round small" aria-label="Edit monthly budget" onClick={onEdit}>
          <LuPencil />
        </button>
      </div>
      <div className="gauge">
        <svg viewBox="0 0 280 162" aria-hidden="true">
          {Array.from({ length: 65 }, (_, i) => (
            <path
              key={i}
              transform={"rotate(" + (-98 + (i * 196) / 64) + " 140 140)"}
              d="M140 9 V34"
              strokeWidth="4.1"
              strokeLinecap="round"
              stroke={i < Math.round(pct * 0.65) ? (exceeded ? "#ffab70" : "#d1f96b") : "#48494d"}
            />
          ))}
        </svg>
        <div>
          {budget ? (
            <>
              <strong className={pct > 999 ? "long" : ""}>{pct}%</strong>
              <p>of {money(budget)} used</p>
            </>
          ) : (
            <p>No budget set</p>
          )}
        </div>
      </div>
      <div className="budget-stats">
        <div>
          <p>
            <i />
            Spent
          </p>
          <strong>{money(spent)}</strong>
        </div>
        <div>
          <p>
            <i />
            {exceeded ? "Over budget" : "Remaining"}
          </p>
          <strong>{budget ? money(Math.abs(budget - spent)) : "—"}</strong>
        </div>
      </div>
      {!budget && <SetBudgetButton onEdit={onEdit} />}
    </section>
  );
}
