import { useEffect, useRef, useState } from "react";
import { LuMic } from "react-icons/lu";
import { getBalance, getExpenses, saveBalance } from "../utils/expenseLogic";
import { dateKey, formatter, round, total, updateEntry } from "../utils/planner";
import { parseWithGemini } from "../utils/geminiHelper";

const SpeechRecognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const examples = [
  "Add expense 500 groceries",
  "Set balance 10000",
  "Add balance 200",
  "Show balance",
  "Delete last expense",
];

function localCommand(input) {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/(\d)\s+(?=\d)/g, "$1");
  const match = text.match(/\d+(?:\.\d+)?/);
  const amount = Number(match?.[0]);
  const params = { amount };
  if (/^(show balance|what.s my balance)/.test(text)) return { intent: "show_balance" };
  if (/^delete last expense/.test(text)) return { intent: "delete_last" };
  if (/^help/.test(text)) return { intent: "help" };
  if (!amount || /-\s*\d/.test(text)) return null;
  if (/^(top up|add balance)/.test(text)) return { intent: "top_up_balance", params };
  if (/^(set|update) balance/.test(text)) return { intent: "set_balance", params };
  if (/^(add expense|(?:i )?(?:paid|spent))/.test(text)) {
    params.name = text
      .replace(/^(add expense|(?:i )?(?:paid|spent))/, "")
      .replace(match[0], "")
      .replace(/\b(rupees?|rs|dollars?|inr|usd|for|on)\b|[₹$]/g, "")
      .trim();
    return { intent: "add_expense", params };
  }
}

export default function VoiceAssistant({ onExpenseChanged, demo, currency }) {
  const [command, setCommand] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [cloud, setCloud] = useState(false);
  const recognition = useRef(null);
  const mounted = useRef(false);
  const money = formatter(currency);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  async function run(text, spoken = false) {
    setBusy(true);
    let reply;
    try {
      const parsed = localCommand(text) || (cloud && (await parseWithGemini(text)));
      if (!mounted.current) return;
      const { intent, params } = parsed || {};
      const amount = round(Number(params?.amount));
      const expenses = getExpenses();
      if (intent === "show_balance") reply = "Your balance is " + money(getBalance() - total(expenses));
      else if (intent === "help") reply = "Select an example below to try it.";
      else if (intent === "delete_last") {
        const last = expenses.at(-1);
        if (!last) reply = "No expenses to delete.";
        else if (window.confirm("Delete " + last.name + " for " + money(last.amount) + "?")) {
          updateEntry({ ...last, income: false, index: expenses.length - 1 }, null);
          reply = "Expense deleted.";
        } else reply = "Cancelled.";
      } else if (!(amount > 0 && amount <= 99999999999))
        reply = "Try a command like “Add expense 500 groceries”.";
      else if (intent === "add_expense" || intent === "top_up_balance") {
        const income = intent === "top_up_balance";
        const name = income ? "Balance added" : params.name || "Voice expense";
        updateEntry(null, {
          income,
          amount,
          name,
          category: "Other",
          date: dateKey(new Date()),
          created: Date.now(),
        });
        reply = income
          ? "Added " + money(amount) + " to your balance."
          : "Added " + money(amount) + " for " + name + ".";
      } else if (intent === "set_balance") {
        if (window.confirm("Set your current balance to " + money(amount) + "?")) {
          saveBalance(round(amount + total(expenses)));
          reply = "Balance set to " + money(amount);
        } else reply = "Cancelled.";
      } else reply = "Command not recognized. Try an example below.";
      onExpenseChanged();
    } catch {
      reply = "Command failed. Please try again.";
    } finally {
      setBusy(false);
    }
    setFeedback(reply);
    if (spoken && window.speechSynthesis)
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(reply));
  }

  function listen() {
    if (listening) return recognition.current?.stop();
    const mic = new SpeechRecognition();
    recognition.current = mic;
    mic.lang = "en-IN";
    mic.onresult = (e) => {
      const text = e.results[0][0].transcript;
      setCommand(text);
      run(text, true);
    };
    mic.onerror = () => setFeedback("Could not hear you. Check microphone access or type a command.");
    mic.onend = () => setListening(false);
    mic.start();
    setListening(true);
  }
  return (
    <>
      <h2 id="dialog-title">Voice commands</h2>
      {demo && <p>Commands use your own ledger. Adding a record hides the sample data.</p>}
      {SpeechRecognition && (
        <button className="primary" disabled={busy} onClick={listen}>
          <LuMic />
          {listening ? "Listening… Tap to stop" : "Speak a command"}
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(command);
        }}
      >
        <label>
          Type a command
          <input
            value={command}
            required
            onChange={(e) => setCommand(e.target.value)}
            placeholder={examples[0]}
          />
        </label>
        {import.meta.env.VITE_GEMINI_API_KEY && (
          <label className="cloud">
            <input type="checkbox" checked={cloud} onChange={(e) => setCloud(e.target.checked)} />
            Send unrecognized commands to Gemini
          </label>
        )}
        <button className="secondary" disabled={busy || listening}>
          {busy ? "Processing…" : "Run command"}
        </button>
      </form>
      {feedback && <p role="status">{feedback}</p>}
      <div className="examples">
        {examples.map((text) => (
          <button key={text} onClick={() => setCommand(text)}>
            {text}
          </button>
        ))}
      </div>
    </>
  );
}
