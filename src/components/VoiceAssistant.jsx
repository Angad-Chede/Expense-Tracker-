import { useState } from "react";

function VoiceAssistant() {

  const [text, setText] = useState("");

  const startListening = () => {

    const recognition = new window.webkitSpeechRecognition();
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      const speech = event.results[0][0].transcript;
      setText(speech);
    };

    recognition.start();
  };

  return (
    <div className="voice-box">

      <button onClick={startListening}>
        Speak
      </button>

      <p>Recognized Text: {text}</p>

    </div>
  );
}

export default VoiceAssistant;
