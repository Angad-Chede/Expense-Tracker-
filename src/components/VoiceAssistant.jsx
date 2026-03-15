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

// ── Robust spoken-amount parser ────────────────────────────────
function parseSpokenAmount(text) {
  if (!text || typeof text !== "string") return null;

  let cleaned = text
    .replace(/[₹$€£¥]/g, "")
    .replace(/\b(rupees?|rs\.?|rp|dollars?|inr|usd)\b/gi, "")
    .replace(/,/g, "")
    .trim();

  if (!cleaned) return null;

  const tokens = cleaned.split(/\s+/);
  const digitRuns = [];
  let currentRun = [];

  for (let i = 0; i <= tokens.length; i++) {
    const t = tokens[i];
    if (t && /^\d+(\.\d+)?$/.test(t)) {
      currentRun.push(t);
    } else {
      if (currentRun.length > 0) {
        digitRuns.push(currentRun.join(""));
        currentRun = [];
      }
    }
  }

  if (digitRuns.length === 0) return null;

  let best = null;
  for (const dr of digitRuns) {
    const num = Number(dr);
    if (!isNaN(num) && num > 0 && (best === null || num > best)) {
      best = num;
    }
  }

  return best;
}

function extractDescription(text) {
  if (!text) return "Voice Expense";
  const words = text
    .replace(/[₹$€£¥,]/g, "")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 0 &&
        !/^\d+(\.\d+)?$/.test(w) &&
        !/^(rupees?|rs\.?|rp|rup|dollars?|inr|usd|add|expense|spent|paid|pay|for|on|of|the|a|an|i|my|to|it|is|was|amount|balance|set|update|budget)$/i.test(
          w
        )
    );
  return words.length > 0 ? words.join(" ") : "Voice Expense";
}

function normalizeTranscriptForDedupe(text) {
  if (!text) return "";
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.,!?;:]+$/g, "");
}

function VoiceAssistant({ onExpenseChanged }) {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [manualCommand, setManualCommand] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  // NEW: floating widget state
  const [isOpen, setIsOpen] = useState(false);

  const recognitionRef = useRef(null);
  const panelRef = useRef(null);

  const lastProcessedRef = useRef({ transcript: "", time: 0 });
  const isProcessingRef = useRef(false);

  const speakMessage = useCallback((message) => {
    if (!window.speechSynthesis) return;

    const clean = message
      .replace(
        /[\u{1F600}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu,
        ""
      )
      .trim();

    if (!clean) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "en-US";
    utterance.rate = 1;
    utterance.pitch = 1;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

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

  // Optional: close on ESC
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  const handleAddExpense = useCallback(
    (speech) => {
      const amount = parseSpokenAmount(speech);

      if (!amount) {
        const msg = "Couldn't detect an amount. Try saying: add expense 500 food";
        setFeedback(`❌ ${msg}`);
        speakMessage(msg);
        return;
      }

      const stripped = speech.toLowerCase().replace(/^add expense\s*/i, "");
      const name = extractDescription(stripped);

      const expenses = getExpenses();
      addExpense(expenses, name, amount);

      const msg = `Added ${amount} rupees for ${name}`;
      setFeedback(`✅ ${msg}`);
      speakMessage(msg);

      if (onExpenseChanged) {
        onExpenseChanged();
      }
    },
    [onExpenseChanged, speakMessage]
  );

  const handleBalanceCommand = useCallback(
    (speech) => {
      const lower = speech.toLowerCase().trim();
      const amount = parseSpokenAmount(speech);

      if (!amount) {
        const msg = "Couldn't detect balance amount. Try saying: set balance 10000";
        setFeedback(`❌ ${msg}`);
        speakMessage(msg);
        return;
      }

      const oldBalance = Number(getBalance());
      let newBalance;
      let msg;

      const isIncrement =
        lower.startsWith("add balance") || lower.startsWith("top up");

      if (isIncrement) {
        newBalance = oldBalance + amount;
        msg = `Added ${amount} rupees to balance. Balance: ${oldBalance} → ${newBalance} rupees`;
      } else {
        newBalance = amount;
        msg = `Balance set to ${newBalance} rupees`;
      }

      saveBalance(newBalance);

      setFeedback(`💳 ${msg}`);
      speakMessage(msg);

      if (onExpenseChanged) {
        onExpenseChanged();
      }
    },
    [onExpenseChanged, speakMessage]
  );

  const handleShowBalance = useCallback(() => {
    const expenses = getExpenses();
    const balance = getBalance();
    const current = calculateCurrentBalance(expenses, balance);

    const msg = `Your current balance is ${current} rupees`;
    setFeedback(`💰 ${msg}`);
    speakMessage(msg);
  }, [speakMessage]);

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

    deleteExpense(expenses, lastIndex);

    const msg = `Deleted last expense of ${last.amount} rupees for ${last.name}`;
    setFeedback(`🗑️ ${msg}`);
    speakMessage(msg);

    if (onExpenseChanged) {
      onExpenseChanged();
    }
  }, [onExpenseChanged, speakMessage]);

  const handleHelp = useCallback(() => {
    const msg =
      "Available commands: add expense (amount) (name), set balance (amount), top up balance (amount), show balance, delete last expense, or help.";
    setFeedback(`ℹ️ ${msg}`);
    speakMessage(msg);
  }, [speakMessage]);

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
          addExpense(expenses, name, amount);
          const msg = `Added ${amount} rupees for ${name}`;
          setFeedback(`✅ ${msg}`);
          speakMessage(msg);
          if (onExpenseChanged) onExpenseChanged();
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
          if (onExpenseChanged) onExpenseChanged();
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
          if (onExpenseChanged) onExpenseChanged();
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

  const processCommand = useCallback(
    async (speech) => {
      if (!speech || typeof speech !== "string" || !speech.trim()) return;
      const trimmed = speech.trim();
      const normalized = normalizeTranscriptForDedupe(trimmed);

      if (isProcessingRef.current) return;

      const now = Date.now();
      if (
        normalized === lastProcessedRef.current.transcript &&
        now - lastProcessedRef.current.time < 3000
      ) {
        return;
      }

      isProcessingRef.current = true;
      lastProcessedRef.current = { transcript: normalized, time: now };

      setText(trimmed);
      setIsProcessing(true);
      setFeedback("🧠 AI is thinking...");
      setError("");

      try {
        const parsed = await parseWithGemini(trimmed);

        if (parsed) {
          handleGeminiIntent(parsed);
        } else {
          keywordFallback(trimmed);
        }
      } catch {
        keywordFallback(trimmed);
      } finally {
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    },
    [handleGeminiIntent, keywordFallback]
  );

  const startListening = () => {
    setError("");
    setFeedback("");
    setIsOpen(true);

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
      if (!event.results[0].isFinal) return;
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

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const runManualCommand = () => {
    if (isProcessingRef.current) return;

    const input = manualCommand.trim();
    if (!input) {
      const msg = "Please enter a command first";
      setFeedback(`⚠️ ${msg}`);
      speakMessage(msg);
      return;
    }

    const normalized = normalizeTranscriptForDedupe(input);
    const now = Date.now();
    if (
      normalized === lastProcessedRef.current.transcript &&
      now - lastProcessedRef.current.time < 3000
    ) {
      setFeedback(`⚠️ This command was just processed.`);
      setManualCommand("");
      return;
    }

    setError("");
    setFeedback("");
    processCommand(input);
    setManualCommand("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      runManualCommand();
    }
  };

  const handleSuggestion = (command) => {
    setManualCommand(command);
    setIsOpen(true);
  };

  const getStatusLabel = () => {
    if (!isSupported) return "Unsupported";
    if (isProcessing) return "Thinking...";
    if (isListening) return "Listening...";
    return "Ready";
  };

  return (
    <div className="voice-widget-root">
      <button
        className={`voice-fab ${isOpen ? "open" : ""} ${isListening ? "listening" : ""} ${isProcessing ? "processing" : ""}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close AI voice assistant" : "Open AI voice assistant"}
      >
        <span className="voice-fab-ring"></span>
        <span className="voice-fab-core">
          {isProcessing ? "🧠" : isListening ? "🎙️" : "🎤"}
        </span>
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          className={`voice-widget-panel ${isListening ? "listening" : ""} ${isProcessing ? "processing" : ""}`}
        >
          <div className="voice-widget-header">
            <div className="voice-widget-title-wrap">
              <div className="voice-widget-avatar">AI</div>
              <div>
                <h3 className="voice-widget-title">AI Expense Copilot</h3>
                <p className={`voice-widget-status ${isListening ? "live" : ""}`}>
                  <span className="status-dot"></span>
                  {getStatusLabel()}
                </p>
              </div>
            </div>

            <button
              className="voice-widget-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
            >
              ✕
            </button>
          </div>

          {!isSupported ? (
            <div className="voice-message error">
              ⚠️ Speech Recognition is not supported in this browser. Please use Chrome, Edge, or Safari.
            </div>
          ) : (
            <>
              <div className="voice-main-action">
                <button
                  onClick={isListening ? stopListening : startListening}
                  className={`voice-orb ${isListening ? "listening" : ""} ${isProcessing ? "processing" : ""}`}
                  aria-label={isListening ? "Stop voice recognition" : "Start voice recognition"}
                  disabled={isProcessing}
                >
                  <span className="voice-orb-inner">
                    {isProcessing ? "🧠" : isListening ? "⏹" : "🎤"}
                  </span>
                </button>

                <p className="voice-orb-label">
                  {isProcessing
                    ? "AI is processing..."
                    : isListening
                    ? "Listening... tap to stop"
                    : "Tap to speak"}
                </p>
              </div>

              <div className="voice-input-row">
                <input
                  type="text"
                  placeholder='Try: "I spent 500 on groceries"'
                  value={manualCommand}
                  onChange={(e) => setManualCommand(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="voice-widget-input"
                  aria-label="Type a command"
                  disabled={isProcessing}
                />
                <button
                  onClick={runManualCommand}
                  className="voice-widget-run"
                  disabled={isProcessing}
                >
                  {isProcessing ? "..." : "Run"}
                </button>
              </div>

              <div className="voice-messages-stack">
                {error && <div className="voice-message error">{error}</div>}
                {feedback && (
                  <div
                    className={`voice-message ${
                      feedback.includes("❌")
                        ? "error"
                        : feedback.includes("⚠️")
                        ? "warning"
                        : "success"
                    }`}
                  >
                    {feedback}
                  </div>
                )}
                {text && (
                  <div className="voice-message transcript">
                    <span className="transcript-label">Recognized</span>
                    <span className="transcript-text">{text}</span>
                  </div>
                )}
              </div>

              <div className="voice-suggestions">
                <button onClick={() => handleSuggestion("add expense 500 groceries")}>
                  Add expense
                </button>
                <button onClick={() => handleSuggestion("set balance 10000")}>
                  Set balance
                </button>
                <button onClick={() => handleSuggestion("show balance")}>
                  Show balance
                </button>
                <button onClick={() => handleSuggestion("delete last expense")}>
                  Delete last
                </button>
                <button onClick={() => handleSuggestion("help")}>
                  Help
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default VoiceAssistant;