import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LuArrowLeftRight,
  LuChartColumn,
  LuChevronRight,
  LuCoins,
  LuLayoutGrid,
  LuLogOut,
  LuMic,
  LuPlus,
  LuSearch,
  LuSettings,
  LuUserRound,
  LuWalletMinimal,
  LuX,
} from "react-icons/lu";
import { getUserProfile, saveUserProfile } from "../utils/expenseLogic";
import { dateKey, formatter, readLedger } from "../utils/planner";
import { Overview, Calendar, Budget } from "./Insights";
import { Transactions, History, EntryForm, Reports } from "./Transactions";
import VoiceAssistant from "./VoiceAssistant";

function Dialog({ children, close, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      className={wide ? "wide" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <button className="round small close" aria-label="Close" onClick={close}>
          <LuX />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Rail({ open, demo, name }) {
  return (
    <aside>
      <Link className="logo" to="/" aria-label="Expense Planner">
        <img src="/mark.svg" alt="" />
      </Link>
      <nav aria-label="Planner">
        <button
          className="active"
          aria-label="Dashboard"
          aria-current="page"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <LuLayoutGrid />
        </button>
        <button aria-label="Transactions" onClick={() => open({ type: "list" })}>
          <LuArrowLeftRight />
        </button>
        <button aria-label="Reports" onClick={() => open({ type: "reports" })}>
          <LuChartColumn />
        </button>
        <button aria-label="Budget" onClick={() => open({ type: "budget" })}>
          <LuWalletMinimal />
        </button>
        <Link aria-label="Currency converter" to="/currency">
          <LuCoins />
        </Link>
      </nav>
      <div className="user-nav">
        <button aria-label="Settings" onClick={() => open({ type: "settings" })}>
          <LuSettings />
        </button>
        <Link aria-label="Profile" className="avatar" to="/profile">
          {demo ? <img src="/avatar.svg" alt="" /> : name ? name[0].toUpperCase() : <LuUserRound />}
        </Link>
      </div>
    </aside>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [today, setToday] = useState(() => new Date());
  const [ledger, setLedger] = useState(() => readLedger(today));
  const [modal, open] = useState(null);
  const close = () => open(null);
  const profile = getUserProfile();
  const user = JSON.parse(localStorage.getItem("loggedInUser"));
  const { demo, entries, budget } = ledger;
  const name = profile.fullName?.trim() || user?.name || (demo ? "Alex" : "");
  const currency = profile.currency || "INR";
  const money = formatter(currency);
  function refresh() {
    const now = new Date();
    setToday(now);
    setLedger(readLedger(now));
  }
  function saved() {
    refresh();
    close();
  }
  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) open({ type: "list" });
      }
    }
    const timer = setInterval(() => {
      if (dateKey(new Date()) !== dateKey(today)) refresh();
    }, 60000);
    function syncStorage() {
      close();
      refresh();
    }
    window.addEventListener("storage", syncStorage);
    window.addEventListener("keydown", shortcut);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", syncStorage);
      window.removeEventListener("keydown", shortcut);
    };
  }, [today]);
  const shared = { open, entries, today, money };
  const type = modal?.type;
  return (
    <div className="workspace">
      <Rail {...{ open, demo, name }} />
      <main>
        <header>
          <div className="welcome">
            <div>
              <h1>Hello{name ? ", " + name.split(" ")[0] : ""}!</h1>
              {demo && (
                <button className="demo" onClick={() => open({ type: "demo" })}>
                  Demo data
                </button>
              )}
            </div>
            <p>
              {today.toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="tools">
            <button
              className="search"
              aria-label="Search transactions"
              onClick={() => open({ type: "list" })}
            >
              <LuSearch />
              <span>Search transactions</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="round voice"
              aria-label="Voice commands"
              title="Voice commands"
              onClick={() => open({ type: "voice" })}
            >
              <LuMic />
            </button>
            <button
              className="primary add"
              aria-label="Add transaction"
              onClick={() => open({ type: "entry" })}
            >
              <LuPlus />
              <span>Add transaction</span>
            </button>
          </div>
        </header>
        <div className="dashboard">
          <Overview {...{ ledger, today, money }} />
          <Calendar {...{ entries, today, money }} onDay={(day) => open({ type: "list", day })} />
          <Transactions {...shared} />
          <Budget {...{ ledger, today, money }} onEdit={() => open({ type: "budget" })} />
        </div>
      </main>
      {modal && (
        <Dialog key={type} close={close} wide={type === "list"}>
          {type === "entry" && (
            <EntryForm
              {...{ today, money, demo, currency }}
              initialIncome={modal.income}
              item={modal.item}
              day={modal.day}
              onSave={saved}
            />
          )}
          {type === "list" && <History {...shared} day={modal.day} />}
          {type === "reports" && <Reports {...{ entries, money }} />}
          {type === "voice" && (
            <VoiceAssistant onExpenseChanged={refresh} demo={demo} currency={currency} />
          )}
          {type === "budget" && (
            <>
              <h2 id="dialog-title">Monthly budget</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveUserProfile({ ...profile, monthlyBudget: e.currentTarget.elements.limit.value });
                  saved();
                }}
              >
                <label>
                  Spending limit ({currency})
                  <input
                    autoFocus
                    type="number"
                    min=".01"
                    step=".01"
                    max="99999999999"
                    name="limit"
                    placeholder="0.00"
                    defaultValue={demo ? "" : budget || ""}
                    required
                  />
                </label>
                <p>
                  {demo
                    ? "Saving starts your ledger and hides the sample data."
                    : "This limit applies to each calendar month."}
                </p>
                <button className="primary">Save budget</button>
              </form>
            </>
          )}
          {type === "demo" && (
            <>
              <h2 id="dialog-title">Sample data</h2>
              <p>
                You’re exploring a sample ledger. Start fresh or add your first transaction to switch to
                your own data. Your entries stay in this browser.
              </p>
              <button
                className="primary"
                onClick={() => {
                  localStorage.setItem("plannerStarted", "1");
                  saved();
                }}
              >
                Start fresh
              </button>
            </>
          )}
          {type === "settings" && (
            <>
              <h2 id="dialog-title">Settings</h2>
              <div className="settings">
                <Link to="/profile">
                  <LuUserRound /> Profile & currency <LuChevronRight />
                </Link>
                <button onClick={() => open({ type: "budget" })}>
                  <LuWalletMinimal /> Monthly budget <LuChevronRight />
                </button>
                {demo && (
                  <button onClick={() => open({ type: "demo" })}>
                    Sample data <LuChevronRight />
                  </button>
                )}
                {user ? (
                  <button
                    onClick={() => {
                      localStorage.removeItem("loggedInUser");
                      navigate("/login");
                    }}
                  >
                    <LuLogOut /> Log out
                  </button>
                ) : (
                  <>
                    <Link to="/login">
                      Log in <LuChevronRight />
                    </Link>
                    <Link to="/signup">
                      Create account <LuChevronRight />
                    </Link>
                  </>
                )}
              </div>
              <p>Transactions and preferences are shared across accounts on this browser.</p>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
