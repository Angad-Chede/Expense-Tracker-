import { useState, useRef, useEffect, useCallback } from "react";
import {
  getExpenses,
  getBalance,
  addExpense,
  deleteExpense,
  calculateCurrentBalance,
} from "../utils/expenseLogic";

function VoiceAssistant({ onExpenseChanged }) {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const recognitionRef = useRef(null);

  // Check browser support on mount
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
    }

    // Cleanup on unmount — stop any active recognition
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  // ── Command handlers ──────────────────────────────────────────────

  const handleAddExpense = useCallback(
    (speech) => {
      // Try to pull a number and a name from the spoken text
      // Example: "add expense 500 food" or "add expense groceries 200"
      const words = speech.toLowerCase().replace("add expense", "").trim().split(/\s+/);

      const amountWord = words.find((w) => !isNaN(w) && w !== "");
      const nameWords = words.filter((w) => isNaN(w) || w === "");

      if (!amountWord) {
        setFeedback("❌ Couldn't detect an amount. Try saying: \"add expense 500 food\"");
        return;
      }

      const name = nameWords.length > 0 ? nameWords.join(" ") : "Voice Expense";
      const expenses = getExpenses();
      const updated = addExpense(expenses, name, Number(amountWord));

      setFeedback(`✅ Added ₹${amountWord} for "${name}"`);

      // Notify parent so the dashboard can refresh its data
      if (onExpenseChanged) onExpenseChanged(updated);
    },
    [onExpenseChanged]
  );

  const handleShowBalance = useCallback(() => {
    const expenses = getExpenses();
    const balance = getBalance();
    const current = calculateCurrentBalance(expenses, balance);
    setFeedback(`💰 Your current balance is ₹${current}`);
  }, []);

  const handleDeleteLastExpense = useCallback(() => {
    const expenses = getExpenses();

    if (expenses.length === 0) {
      setFeedback("⚠️ No expenses to delete.");
      return;
    }

    const lastIndex = expenses.length - 1;
    const last = expenses[lastIndex];
    const updated = deleteExpense(expenses, lastIndex);

    setFeedback(`🗑️ Deleted last expense: ₹${last.amount} (${last.name})`);

    if (onExpenseChanged) onExpenseChanged(updated);
  }, [onExpenseChanged]);

  // ── Command router ────────────────────────────────────────────────

  const processCommand = useCallback(
    (speech) => {
      const lower = speech.toLowerCase();

      if (lower.includes("add expense")) {
        handleAddExpense(speech);
      } else if (lower.includes("show balance")) {
        handleShowBalance();
      } else if (lower.includes("delete last expense")) {
        handleDeleteLastExpense();
      } else {
        setFeedback(`🤔 Unrecognised command: "${speech}". Try "add expense 500 food", "show balance", or "delete last expense".`);
      }
    },
    [handleAddExpense, handleShowBalance, handleDeleteLastExpense]
  );

  // ── Speech recognition lifecycle ─────────────────────────────────

  const startListening = () => {
    setError("");
    setFeedback("");

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const speech = event.results[0][0].transcript;
      setText(speech);
      processCommand(speech);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      switch (event.error) {
        case "not-allowed":
          setError("Microphone access denied. Please allow microphone permission.");
          break;
        case "no-speech":
          setError("No speech detected. Please try again.");
          break;
        case "network":
          setError("Network error occurred. Please check your connection.");
          break;
        case "aborted":
          // Intentional abort — no need to alarm the user
          break;
        default:
          setError(`Error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  // ── Render ────────────────────────────────────────────────────────

  if (!isSupported) {
    return (
      <div className="voice-box">
        <p>
          ⚠️ Speech Recognition is not supported in this browser. Please use
          Chrome, Edge, or Safari.
        </p>
      </div>
    );
  }

  return (
    <div className="voice-box">
      <button
        onClick={isListening ? stopListening : startListening}
        className={isListening ? "voice-btn listening" : "voice-btn"}
        aria-label={isListening ? "Stop voice recognition" : "Start voice recognition"}
      >
        {isListening ? "⏹ Stop" : "🎤 Speak"}
      </button>

      {isListening && <p className="voice-status">🎙️ Listening…</p>}
      {error && <p className="voice-error" style={{ color: "red" }}>{error}</p>}
      {feedback && <p className="voice-feedback">{feedback}</p>}
      {text && <p className="voice-text">Recognized: <em>{text}</em></p>}
    </div>
  );
}

export default VoiceAssistant;
