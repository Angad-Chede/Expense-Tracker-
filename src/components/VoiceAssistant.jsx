import { useState, useRef, useEffect, useCallback } from "react";
import {
  getExpenses,
  getBalance,
  addExpense,
  deleteExpense,
  calculateCurrentBalance,
  saveBalance,
} from "../utils/expenseLogic";
import { parseWithGemini } from "../utils/geminiHelper";

function VoiceAssistant({ onExpenseChanged }) {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [manualCommand, setManualCommand] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const recognitionRef = useRef(null);

  // ── Speak text aloud (TTS) ──────────────────────────────────
  const speakMessage = useCallback((message) => {
    if (!window.speechSynthesis) return;

    // Strip emojis so TTS doesn't try to describe them
    const clean = message.replace(
      /[\u{1F600}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu,
      ""
    ).trim();

    if (!clean) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "en-US";
    utterance.rate = 1;
    utterance.pitch = 1;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  // ── Browser support check + cleanup ─────────────────────────
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }

      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // ── Add Expense ─────────────────────────────────────────────
  const handleAddExpense = useCallback(
    (speech) => {
      // Example:
      // "add expense 500 food"
      // "add expense groceries 200"

      const cleanedSpeech = speech.toLowerCase().replace(/^add expense\s*/, "");
      const words = cleanedSpeech.trim().split(/\s+/);

      // Find numeric amount (supports decimals too)
      const amountWord = words.find((w) => /^\d+(\.\d+)?$/.test(w));
      const nameWords = words.filter((w) => !/^\d+(\.\d+)?$/.test(w));

      if (!amountWord) {
        const msg = "Couldn't detect an amount. Try saying: add expense 500 food";
        setFeedback(`❌ ${msg}`);
        speakMessage(msg);
        return;
      }

      const name = nameWords.length > 0 ? nameWords.join(" ") : "Voice Expense";

      const expenses = getExpenses();
      const updated = addExpense(expenses, name, Number(amountWord));

      const msg = `Added ${amountWord} rupees for ${name}`;
      setFeedback(`✅ ${msg}`);
      speakMessage(msg);

      if (onExpenseChanged) {
        onExpenseChanged(updated);
      }
    },
    [onExpenseChanged, speakMessage]
  );

  // ── Set / Add Balance ───────────────────────────────────────
  const handleBalanceCommand = useCallback(
    (speech) => {
      const lower = speech.toLowerCase().trim();

      // "set balance 10000"   → sets balance to 10000
      // "add balance 5000"    → sets balance to 5000
      // "update balance 5000" → sets balance to 5000
      // "top up balance 2000" → adds 2000 to existing balance

      const amountMatch = lower.match(/\d+(\.\d+)?/);

      if (!amountMatch) {
        const msg = "Couldn't detect balance amount. Try saying: set balance 10000";
        setFeedback(`❌ ${msg}`);
        speakMessage(msg);
        return;
      }

      const amount = Number(amountMatch[0]);
      const oldBalance = Number(getBalance());
      let newBalance;
      let msg;

      if (lower.startsWith("top up")) {
        newBalance = oldBalance + amount;
        msg = `Topped up ${amount} rupees. Balance changed from ${oldBalance} to ${newBalance} rupees`;
      } else {
        newBalance = amount;
        msg = `Balance set to ${newBalance} rupees`;
      }

      saveBalance(newBalance);

      setFeedback(`💳 ${msg}`);
      speakMessage(msg);

      if (onExpenseChanged) {
        onExpenseChanged(getExpenses());
      }
    },
    [onExpenseChanged, speakMessage]
  );

  // ── Show Balance ────────────────────────────────────────────
  const handleShowBalance = useCallback(() => {
    const expenses = getExpenses();
    const balance = getBalance();
    const current = calculateCurrentBalance(expenses, balance);

    const msg = `Your current balance is ${current} rupees`;
    setFeedback(`💰 ${msg}`);
    speakMessage(msg);
  }, [speakMessage]);

  // ── Delete Last Expense ─────────────────────────────────────
  const handleDeleteLastExpense = useCallback(() => {
    const expenses = getExpenses();

    if (expenses.length === 0) {
      const msg = "No expenses to delete";
      setFeedback(`⚠️ ${msg}`);
      speakMessage(msg);
      return;
    }

    const lastIndex = expenses.length - 1;
    const last = expenses[lastIndex];

    const updated = deleteExpense(expenses, lastIndex);

    const msg = `Deleted last expense of ${last.amount} rupees for ${last.name}`;
    setFeedback(`🗑️ ${msg}`);
    speakMessage(msg);

    if (onExpenseChanged) {
      onExpenseChanged(updated);
    }
  }, [onExpenseChanged, speakMessage]);

  // ── Help ────────────────────────────────────────────────────
  const handleHelp = useCallback(() => {
    const msg =
      "Available commands: add expense (amount) (name), set balance (amount), top up balance (amount), show balance, delete last expense, or help.";
    setFeedback(`ℹ️ ${msg}`);
    speakMessage(msg);
  }, [speakMessage]);

  // ── Gemini-powered intent handler ───────────────────────────
  const handleGeminiIntent = useCallback(
    (parsed) => {
      const { intent, params } = parsed;

      switch (intent) {
        case "add_expense": {
          const name = params.name || "Voice Expense";
          const amount = Number(params.amount);
          if (!amount || amount <= 0) {
            const msg = "Couldn't detect a valid amount. Try again.";
            setFeedback(`❌ ${msg}`);
            speakMessage(msg);
            return;
          }
          const expenses = getExpenses();
          const updated = addExpense(expenses, name, amount);
          const msg = `Added ${amount} rupees for ${name}`;
          setFeedback(`✅ ${msg}`);
          speakMessage(msg);
          if (onExpenseChanged) onExpenseChanged(updated);
          break;
        }
        case "set_balance": {
          const amount = Number(params.amount);
          if (!amount || amount <= 0) {
            const msg = "Couldn't detect a valid balance amount.";
            setFeedback(`❌ ${msg}`);
            speakMessage(msg);
            return;
          }
          saveBalance(amount);
          const msg2 = `Balance set to ${amount} rupees`;
          setFeedback(`💳 ${msg2}`);
          speakMessage(msg2);
          if (onExpenseChanged) onExpenseChanged(getExpenses());
          break;
        }
        case "top_up_balance": {
          const amount = Number(params.amount);
          if (!amount || amount <= 0) {
            const msg = "Couldn't detect a valid amount to top up.";
            setFeedback(`❌ ${msg}`);
            speakMessage(msg);
            return;
          }
          const oldBal = Number(getBalance());
          const newBal = oldBal + amount;
          saveBalance(newBal);
          const msg3 = `Topped up ${amount} rupees. Balance: ${oldBal} → ${newBal} rupees`;
          setFeedback(`💳 ${msg3}`);
          speakMessage(msg3);
          if (onExpenseChanged) onExpenseChanged(getExpenses());
          break;
        }
        case "show_balance":
          handleShowBalance();
          break;
        case "delete_last":
          handleDeleteLastExpense();
          break;
        case "help":
          handleHelp();
          break;
        default: {
          const msg = 'Unrecognized command. Say "help" to see available commands.';
          setFeedback(`🤔 ${msg}`);
          speakMessage(msg);
        }
      }
    },
    [onExpenseChanged, speakMessage, handleShowBalance, handleDeleteLastExpense, handleHelp]
  );

  // ── Keyword fallback (used when Gemini is unavailable) ──────
  const keywordFallback = useCallback(
    (speech) => {
      const lower = speech.toLowerCase().trim();

      if (lower.startsWith("add expense")) {
        handleAddExpense(speech);
      } else if (
        lower.startsWith("top up") ||
        lower.startsWith("set balance") ||
        lower.startsWith("update balance") ||
        lower.startsWith("add balance")
      ) {
        handleBalanceCommand(speech);
      } else if (lower.includes("show balance")) {
        handleShowBalance();
      } else if (lower.includes("delete last expense")) {
        handleDeleteLastExpense();
      } else if (lower.includes("help") || lower.includes("what can you do")) {
        handleHelp();
      } else {
        const msg = 'Unrecognized command. Say "help" to see available commands.';
        setFeedback(`🤔 ${msg}`);
        speakMessage(msg);
      }
    },
    [handleAddExpense, handleBalanceCommand, handleShowBalance, handleDeleteLastExpense, handleHelp, speakMessage]
  );

  // ── Command Router (Gemini → keyword fallback) ─────────────
  const processCommand = useCallback(
    async (speech) => {
      setText(speech);
      setIsProcessing(true);
      setFeedback("🧠 AI is thinking...");

      try {
        const parsed = await parseWithGemini(speech);

        if (parsed) {
          handleGeminiIntent(parsed);
        } else {
          // Gemini failed — fall back to keywords
          keywordFallback(speech);
        }
      } catch {
        keywordFallback(speech);
      } finally {
        setIsProcessing(false);
      }
    },
    [handleGeminiIntent, keywordFallback]
  );

  // ── Start Listening ─────────────────────────────────────────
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
      processCommand(speech);
    };

    recognition.onerror = (event) => {
      setIsListening(false);

      switch (event.error) {
        case "not-allowed":
          setError("Microphone access denied. Please allow microphone permission.");
          speakMessage("Microphone access denied.");
          break;
        case "no-speech":
          setError("No speech detected. Please try again.");
          speakMessage("No speech detected. Please try again.");
          break;
        case "network":
          setError("Network error occurred. Please check your connection.");
          speakMessage("Network error occurred.");
          break;
        case "aborted":
          break;
        default:
          setError(`Error: ${event.error}`);
          speakMessage("An error occurred.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  // ── Stop Listening ──────────────────────────────────────────
  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  // ── Manual Command ──────────────────────────────────────────
  const runManualCommand = () => {
    if (!manualCommand.trim()) {
      const msg = "Please enter a command first";
      setFeedback(`⚠️ ${msg}`);
      speakMessage(msg);
      return;
    }

    setError("");
    setFeedback("");
    processCommand(manualCommand.trim());
    setManualCommand("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      runManualCommand();
    }
  };

  // ── Browser Not Supported ───────────────────────────────────
  if (!isSupported) {
    return (
      <div className="voice-box">
        <p>
          ⚠️ Speech Recognition is not supported in this browser.
          Please use Chrome, Edge, or Safari.
        </p>
      </div>
    );
  }

  // ── UI ──────────────────────────────────────────────────────
  return (
    <div className="voice-box">
      <button
        onClick={isListening ? stopListening : startListening}
        className={isListening ? "voice-btn listening" : "voice-btn"}
        aria-label={isListening ? "Stop voice recognition" : "Start voice recognition"}
        disabled={isProcessing}
      >
        {isProcessing ? "🧠 Thinking..." : isListening ? "⏹ Stop" : "🎤 Speak"}
      </button>

      {isListening && <p className="voice-status">🎙️ Listening...</p>}
      {isProcessing && <p className="voice-status processing">🧠 AI is processing your command...</p>}

      <div className="manual-command-box">
        <input
          type="text"
          placeholder='Try: "I spent 500 on groceries"'
          value={manualCommand}
          onChange={(e) => setManualCommand(e.target.value)}
          onKeyDown={handleKeyDown}
          className="manual-command-input"
          aria-label="Type a voice command"
          disabled={isProcessing}
        />
        <button
          onClick={runManualCommand}
          className="manual-command-btn"
          disabled={isProcessing}
        >
          {isProcessing ? "..." : "Run"}
        </button>
      </div>

      {error && <p className="voice-error">{error}</p>}
      {feedback && <p className="voice-feedback">{feedback}</p>}
      {text && (
        <p className="voice-text">
          Recognized: <em>{text}</em>
        </p>
      )}
    </div>
  );
}

export default VoiceAssistant;