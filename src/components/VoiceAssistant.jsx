import { useState, useRef, useEffect } from "react";

function VoiceAssistant() {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState("");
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

  const startListening = () => {
    setError("");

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
          setError("Speech recognition was aborted.");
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

  // Browser does not support Speech Recognition at all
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

  const processCommand = (speech) => {

    if (speech.includes("add expense")) {
      handleAddExpense(speech);
    }

    else if (speech.includes("show balance")) {
      handleShowBalance();
    }

    else if (speech.includes("delete last expense")) {
      handleDeleteLastExpense();
    }

  };

  // add expenses for voice

  const handleAddExpense = (speech) => {

    const words = speech.split(" ");

    const amount = words.find(word => !isNaN(word));

    const category = words[words.length - 1];

    if (!amount) {
      alert("Couldn't detect amount");
      return;
    }

    addExpense({
      amount: Number(amount),
      category: category,
      date: new Date().toISOString()
    });

    alert(`Expense added: ₹${amount} for ${category}`);

  };

  // show balance for voice

  const handleShowBalance = () => {
    const balance = calculateCurrentBalance();
    alert(`Your current balance is ₹${balance}`);
  };


  return (
    <div className="voice -box">
      <button
        onClick={isListening ? stopListening : startListening}
        style={{
          backgroundColor: isListening ? "#e74c3c" : "",
        }}
      >
        {isListening ? "Stop" : "Speak"}
      </button>

      {isListening && <p>🎙️ Listening...</p>}
      {error && <p style={{ color: "red" }}>{error}</p>}
      {text && <p>Recognized Text: {text}</p>}
    </div>
  );
}

export default VoiceAssistant;
