import { useState } from "react";
import { Link } from "react-router-dom";
import { suggestCategory } from "../utils/categories";
import { SiApple, SiNike, SiSpotify, SiStarbucks, SiSwiggy, SiUber, SiZomato } from "react-icons/si";
import {
  LuArrowUpRight,
  LuBriefcaseBusiness,
  LuCarFront,
  LuChevronRight,
  LuClapperboard,
  LuFileUp,
  LuHouse,
  LuPlus,
  LuReceiptText,
  LuSearch,
  LuShoppingBag,
  LuTrash2,
  LuUtensils,
} from "react-icons/lu";
import {
  asDate,
  categories,
  dateKey,
  displayDate,
  shift,
  sources,
  total,
  updateEntry,
} from "../utils/planner";

const brands = {
  spotify: [SiSpotify, "#20dc69", "#111", 39],
  swiggy: [SiSwiggy, "#fff", "#ff641d", 24],
  uber: [SiUber, "white", "#080808", 29],
  apple: [SiApple, "#161618", "#f3f3f3", 23],
  nike: [SiNike, "white", "black", 28],
  starbucks: [SiStarbucks, "white", "#01704b", 35],
  zomato: [SiZomato, "white", "#d93247", 32],
};
const icons = {
  "Food & Dining": LuUtensils,
  Shopping: LuShoppingBag,
  Transport: LuCarFront,
  Entertainment: LuClapperboard,
  Housing: LuHouse,
};

function Merchant({ item }) {
  const merchant = item.name.toLowerCase().split(" ")[0];
  const [Icon, color, background, size] =
    (Object.hasOwn(brands, merchant) && brands[merchant]) ||
    (item.income
      ? [LuBriefcaseBusiness, "#1e2614", "#d1f96b", 20]
      : [icons[item.category] || LuReceiptText, "#dedfff", "#42424b", 20]);
  return (
    <span className="merchant" style={{ color, background }}>
      <Icon size={size} />
    </span>
  );
}

export function Transactions({ entries, today, money, open, all = false }) {
  return (
    <section className="panel recent">
      <div className="panel-title">
        <h2>{all ? "Transactions" : "Recent transactions"}</h2>
        {!all && (
          <button className="text-action" onClick={() => open({ type: "list" })}>
            View all <LuArrowUpRight />
          </button>
        )}
      </div>
      <Rows {...{ entries: entries.slice(0, 5), today, money, open }} />
      <Link className="text-action import-link" to="/import"><LuFileUp /> Import bank statement</Link>
    </section>
  );
}

function Rows({ entries, today, money, open }) {
  if (!entries.length)
    return (
      <div className="empty">
        <LuReceiptText size={32} />
        No transactions here yet.
      </div>
    );
  return (
    <div className="rows">
      {entries.map((item) => {
        const day =
          item.date === dateKey(today)
            ? "Today"
            : item.date === dateKey(shift(today, -1))
              ? "Yesterday"
              : asDate(item.date).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: item.date.slice(0, 4) === String(today.getFullYear()) ? undefined : "numeric",
                });
        return (
          <button
            key={item.income + "-" + item.index}
            className="transaction"
            onClick={() => open({ type: "entry", item })}
          >
            <Merchant item={item} />
            <span className="name">{item.name}</span>
            <span className="category">{item.category}</span>
            <time dateTime={item.date}>{day}</time>
            <span className={item.income ? "credit" : ""}>
              {item.income ? "+" : "−"}
              {money(item.amount)}
            </span>
            <LuChevronRight />
          </button>
        );
      })}
    </div>
  );
}

export function History({ entries, day, today, money, open }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const matches = entries.filter(
    (e) =>
      (!day || e.date === day) &&
      (filter === "All" || e.income === (filter === "Income")) &&
      [e.name, e.category, e.date, e.amount, e.paymentApp, displayDate(e.date)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <h2 id="dialog-title">{day ? displayDate(day) : "All transactions"}</h2>
      {!day && <Link className="text-action" to="/import"><LuFileUp /> Import bank statement</Link>}
      <label className="searchbox">
        <LuSearch />
        <input
          autoFocus
          type="search"
          placeholder="Search transactions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="tabs">
        {["All", "Expenses", "Income"].map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => setFilter(t)}>
            {t}
          </button>
        ))}
      </div>
      <Rows entries={matches} {...{ today, money, open }} />
      <div className="panel-title">
        <p>{money(total(matches.filter((e) => !e.income)))} spent</p>
        {(!day || day <= dateKey(today)) && (
          <button
            className="primary"
            onClick={() => open({ type: "entry", day, income: filter === "Income" })}
          >
            <LuPlus />
            Add transaction
          </button>
        )}
      </div>
    </>
  );
}

export function EntryForm({ item, day, initialIncome, today, demo, money, currency, onSave }) {
  const [income, setIncome] = useState(item?.income || initialIncome || false);
  const [deleting, setDeleting] = useState(false);
  const [description, setDescription] = useState(item?.name || "");
  const [chosen, setChosen] = useState(item?.category);
  const title = income ? "income" : "expense";
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = form.get("name").trim();
    if (!name && !income) return;
    updateEntry(item, {
      ...(item?.draftId ? { draftId: item.draftId, paymentApp: item.paymentApp } : {}),
      income,
      name: name || form.get("category"),
      amount: Number(form.get("amount")),
      category: form.get("category"),
      date: form.get("date"),
      created: item?.created || Date.now(),
    });
    onSave();
  }
  if (item && demo)
    return (
      <>
        <h2 id="dialog-title">Sample transaction</h2>
        <div className="sample">
          <Merchant item={item} />
          <div>
            {item.name}
            <p>
              {item.category} · {displayDate(item.date)}
            </p>
          </div>
          <strong>{money(item.amount)}</strong>
        </div>
        <p>Sample transactions are read-only. Adding your first transaction starts your own ledger.</p>
      </>
    );
  if (deleting)
    return (
      <>
        <h2 id="dialog-title">Delete {title}?</h2>
        <p>
          {item.name} · {money(item.amount)} · {displayDate(item.date)}
        </p>
        <div className="actions">
          <button onClick={() => setDeleting(false)}>Cancel</button>
          <button
            className="danger"
            onClick={() => {
              updateEntry(item, null);
              onSave();
            }}
          >
            Delete {title}
          </button>
        </div>
      </>
    );
  return (
    <>
      <h2 id="dialog-title">
        {item ? "Edit" : "Add"} {title}
      </h2>
      {!item && (
        <div className="tabs">
          <button aria-pressed={!income} onClick={() => { setIncome(false); setChosen(null); }}>
            Expense
          </button>
          <button aria-pressed={income} onClick={() => { setIncome(true); setChosen(null); }}>
            Income
          </button>
        </div>
      )}
      <form onSubmit={submit}>
        <label>
          Amount ({currency})
          <input
            required
            autoFocus
            name="amount"
            type="number"
            inputMode="decimal"
            min=".01"
            max="99999999999"
            step=".01"
            placeholder="0.00"
            defaultValue={item?.amount}
          />
        </label>
        <label>
          {income ? "Source (optional)" : "Expense name"}
          <input
            name="name"
            maxLength={65}
            pattern=".*\S.*"
            required={!income}
            placeholder={income ? "Salary" : "e.g. Groceries"}
            value={description}
            onChange={event => setDescription(event.target.value)}
          />
        </label>
        <div className="fields">
          <label>
            Category
            <select name="category" value={chosen || suggestCategory(description, income)}
              onChange={event => setChosen(event.target.value)}>
              {(income ? sources : categories).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              type="date"
              name="date"
              defaultValue={item?.date || day || dateKey(today)}
              required
              max={dateKey(today)}
              min="1900-01-01"
            />
          </label>
        </div>
        {item?.paymentApp && <p>Reviewed from {item.paymentApp}</p>}
        {demo && <p>Saving starts your ledger and hides the sample data.</p>}
        <div className="actions">
          {item && (
            <button type="button" className="danger" onClick={() => setDeleting(true)}>
              <LuTrash2 />
              Delete
            </button>
          )}
          <button className="primary">
            {item ? "Save changes" : income ? "Add balance" : "Add expense"}
          </button>
        </div>
      </form>
    </>
  );
}

export function Reports({ entries, money }) {
  const [range, setRange] = useState("Month");
  const groups = new Map();
  const expenses = entries.filter((e) => !e.income);
  for (const e of expenses) {
    const key =
      range === "Category" ? e.category : e.date.slice(0, { Day: 10, Month: 7, Year: 4 }[range]);
    groups.set(key, (groups.get(key) || 0) + Number(e.amount));
  }
  const max = Math.max(...groups.values(), 1);
  return (
    <>
      <h2 id="dialog-title">Expense reports</h2>
      <p>All-time spending · {money(total(expenses))}</p>
      <div className="tabs">
        {["Day", "Month", "Year", "Category"].map((t) => (
          <button key={t} aria-pressed={t === range} onClick={() => setRange(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="groups">
        {!groups.size && <p>Record an expense to see your report.</p>}
        {[...groups].map(([key, value]) => (
          <div key={key}>
            <div className="panel-title">
              <span>
                {range === "Day"
                  ? displayDate(key)
                  : range === "Month"
                    ? asDate(key + "-01").toLocaleString("en-US", { month: "long", year: "numeric" })
                    : key}
              </span>
              <strong>{money(value)}</strong>
            </div>
            <div className="track">
              <span style={{ width: (value / max) * 100 + "%" }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
