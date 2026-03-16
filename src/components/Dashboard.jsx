import { Link, useNavigate } from "react-router-dom";
import Chart from "react-apexcharts";
import { useState, useEffect, useMemo } from "react";
import Loader from "./Loader";
import PageWrapper from "./PageWrapper";
import VoiceAssistant from "./VoiceAssistant";

import {
  getExpenses,
  getBalance,
  calculateCurrentBalance,
  addExpense,
  deleteExpense,
  saveBalance,
} from "../utils/expenseLogic";

function Dashboard() {
  const [expenses, setExpenses] = useState([]);
  const [balance, setBalance] = useState(0);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showBalanceModal, setShowBalanceModal] = useState(false);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [balanceInput, setBalanceInput] = useState("");

  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("day");

  const [loggedInUser, setLoggedInUser] = useState(() => {
    const saved = localStorage.getItem("loggedInUser");
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    setExpenses(getExpenses());
    setBalance(getBalance());
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("loggedInUser");
    setLoggedInUser(null);
    navigate("/login");
  };

  const handleAddExpense = (e) => {
    e.preventDefault();

    if (!name || !amount) {
      alert("Please enter expense name and amount");
      return;
    }

    const updated = addExpense(expenses, name, Number(amount));
    setExpenses(updated);
    setName("");
    setAmount("");
    setShowExpenseModal(false);
  };

  const handleAddBalance = () => {
    if (!balanceInput || Number(balanceInput) <= 0) {
      alert("Please enter a valid amount");
      return;
    }

    const currentBalance = getBalance();
    const newBalance = currentBalance + Number(balanceInput);
    saveBalance(newBalance);
    setBalance(newBalance);
    setBalanceInput("");
    setShowBalanceModal(false);
  };

  const handleDeleteExpense = (index) => {
    const updated = deleteExpense(expenses, index);
    setExpenses(updated);
  };

  const handleVoiceExpenseChanged = () => {
    setExpenses(getExpenses());
    setBalance(getBalance());
  };

  const goToPage = (path) => {
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      navigate(path);
    }, 1200);
  };

  // 🔥 NEW: smooth navigation for profile page
  const goToProfile = () => {
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      navigate("/profile");
    }, 700);
  };

  // ── Group expenses by active tab ──────────────────────────
  const filteredChartData = useMemo(() => {
    const grouped = {};

    expenses.forEach((e) => {
      let key;
      if (activeTab === "day") {
        key = e.date;
      } else if (activeTab === "month") {
        key = e.date?.slice(0, 7);
      } else {
        key = e.date?.slice(0, 4);
      }

      if (!key) return;
      grouped[key] = (grouped[key] || 0) + Number(e.amount);
    });

    const sortedKeys = Object.keys(grouped).sort();

    return {
      labels: sortedKeys,
      values: sortedKeys.map((k) => grouped[k]),
    };
  }, [expenses, activeTab]);

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [expenses]
  );

  const chartData = {
    series: [
      {
        name: "Expenses",
        data: filteredChartData.values,
      },
    ],
    options: {
      chart: {
        type: "line",
        background: "transparent",
        toolbar: { show: false },
      },
      stroke: {
        curve: "smooth",
        width: 4,
      },
      xaxis: {
        categories: filteredChartData.labels,
        labels: {
          style: { colors: "#ccc" },
        },
      },
      yaxis: {
        labels: {
          style: { colors: "#ccc" },
          formatter: (val) => `₹${val}`,
        },
      },
      tooltip: {
        theme: "dark",
        y: {
          formatter: (val) => `₹${val}`,
        },
      },
      grid: {
        borderColor: "rgba(255,255,255,0.2)",
      },
      theme: {
        mode: "dark",
      },
    },
  };

  if (loading) {
    return <Loader />;
  }

  return (
    <PageWrapper>
      <>
        <nav className="navbar">
          <div className="nav-left">
            <img src="/logo.png" className="nav-logo" alt="logo" />
            <h2 className="brand">ExpenseTracker</h2>
          </div>

          <ul className="nav-links">
            <li>
              <Link to="/">Dashboard</Link>
            </li>

            <li>
              <a
                href="#expense-section"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("expense-section")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Expenses
              </a>
            </li>

            <li>
              <a
                href="#analytics-section"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById("analytics-section")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Reports
              </a>
            </li>

            <li>
              <Link
                to="/currency"
                onClick={(e) => {
                  e.preventDefault();
                  setLoading(true);

                  setTimeout(() => {
                    navigate("/currency");
                  }, 900);
                }}
              >
                Currency-Exchanger
              </Link>
            </li>

            {/* ✅ UPDATED PROFILE LINK */}
            <li>
              <Link
                to="/profile"
                onClick={(e) => {
                  e.preventDefault();
                  goToProfile();
                }}
              >
                Profile
              </Link>
            </li>
          </ul>

          <div className="nav-right">
            {loggedInUser ? (
              <>
                {/* ✅ UPDATED: user name clickable -> profile */}
                <button
                  className="user-greeting profile-link-btn"
                  onClick={goToProfile}
                  title="Go to Profile"
                >
                  Hi, {loggedInUser.name}
                </button>

                <button className="nav-btn logout-btn" onClick={handleLogout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <button
                  className="login-link"
                  onClick={() => goToPage("/login")}
                >
                  Login
                </button>

                <button
                  className="nav-btn"
                  onClick={() => goToPage("/signup")}
                >
                  SIGN-UP
                </button>
              </>
            )}
          </div>
        </nav>

        <div className="container">
          <div className="hero">
            <h1>Track Expenses Effortlessly</h1>
            <p className="subtitle">
              Improve accountability and Enhance financial performance.
            </p>
          </div>

          <div className="dashboard">
            <div className="left-side">
              <div className="card balance">
                <h3>Current Balance</h3>
                <p className="amount">
                  ₹ {calculateCurrentBalance(expenses, balance) || 0}
                </p>
              </div>

              <div className="card balance">
                <h3>Total Spent</h3>
                <p className="amount" style={{ color: "#ff6b6b" }}>
                  ₹ {totalSpent || 0}
                </p>
              </div>

              <div className="actions">
                <div
                  className="card action"
                  onClick={() => setShowExpenseModal(true)}
                >
                  <h3>Add Expense</h3>
                </div>

                <div
                  className="card action"
                  onClick={() => setShowBalanceModal(true)}
                >
                  <h3>Add Balance</h3>
                </div>
              </div>
            </div>

            <div className="right-side" id="expense-section">
              <div className="card">
                <h3>Recent Expenses</h3>

                <div className="expense-list">
                  {expenses.length > 0 ? (
                    expenses.map((exp, i) => (
                      <div className="expense" key={i}>
                        <div className="expense-name">{exp.name}</div>
                        <div className="expense-date">{exp.date}</div>
                        <div className="expense-amount">₹ {exp.amount}</div>

                        <button
                          className="delete-btn"
                          onClick={() => handleDeleteExpense(i)}
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  ) : (
                    <p>No expenses added yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="analytics" id="analytics-section">
            <div className="analytics-section">
              <div className="analytics-header">
                <h2>Expense Analytics</h2>

                <div className="graph-tabs">
                  {["day", "month", "year"].map((tab) => (
                    <button
                      key={tab}
                      className={activeTab === tab ? "active" : ""}
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab.charAt(0).toUpperCase() + tab.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {filteredChartData.values.length > 0 ? (
                <Chart
                  options={chartData.options}
                  series={chartData.series}
                  type="line"
                  height={350}
                />
              ) : (
                <p
                  style={{
                    textAlign: "center",
                    color: "#aaa",
                    padding: "2rem",
                  }}
                >
                  No expense data to display. Add some expenses first!
                </p>
              )}
            </div>
          </div>

          <div className="secondary">
            <h3>
              Monitor daily expenses, categorize spending, and optimize your
              budget effortlessly.
            </h3>
            <p>
              Record expenses instantly. Analyze spending patterns. Make smarter
              financial decisions.
            </p>
          </div>
        </div>

        {showExpenseModal && (
          <div className="modal" style={{ display: "flex" }}>
            <div className="modal-content">
              <button
                className="close-btn"
                onClick={() => setShowExpenseModal(false)}
              >
                ✕
              </button>

              <h2>Add Expense</h2>

              <form onSubmit={handleAddExpense}>
                <div className="form-group">
                  <label>Expense Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Amount</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn-primary">
                  Add Expense
                </button>
              </form>
            </div>
          </div>
        )}

        {showBalanceModal && (
          <div className="modal" style={{ display: "flex" }}>
            <div className="modal-content">
              <button
                className="close-btn"
                onClick={() => setShowBalanceModal(false)}
              >
                ✕
              </button>

              <h2>Add Balance</h2>

              <input
                type="number"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
              />

              <button className="btn-primary" onClick={handleAddBalance}>
                Add Balance
              </button>
            </div>
          </div>
        )}

        {/* 🔥 Voice Assistant Added Here */}
        <VoiceAssistant onExpenseChanged={handleVoiceExpenseChanged} />
      </>
    </PageWrapper>
  );
}

export default Dashboard;