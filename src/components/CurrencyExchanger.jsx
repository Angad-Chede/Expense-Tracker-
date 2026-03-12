import { useState } from "react";
import { convertCurrency } from "../utils/currencyAPI";
import PageWrapper from "./PageWrapper";

const currencySymbols = {
  USD: "$", INR: "₹", EUR: "€", GBP: "£", JPY: "¥",
  AUD: "A$", CAD: "C$", CHF: "CHF", CNY: "¥", SGD: "S$",
};

const currencyList = Object.keys(currencySymbols);

function CurrencyExchanger() {

  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("INR");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleConvert = async () => {
    if (!amount) {
      alert("Enter amount");
      return;
    }

    setError("");
    const converted = await convertCurrency(from, to, Number(amount));

    if (converted === null) {
      setError("Conversion failed. Please check your connection and try again.");
      setResult(null);
      return;
    }

    setResult(converted);
  };
return (
<PageWrapper>
    <div className="currency-page">

        <div className="converter-wrapper">

        <div className="converter-card">

            <h2 className="converter-title">Currency Converter</h2>

            <div className="converter-row">

                <input
                    className="converter-input"
                    type="number"
                    value={amount}
                    onChange={(e)=>setAmount(e.target.value)}
                />

                <select
                    className="converter-select"
                    value={from}
                    onChange={(e)=>setFrom(e.target.value)}
                >
                    {currencyList.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                </select>

                →

                <select
                    className="converter-select"
                    value={to}
                    onChange={(e)=>setTo(e.target.value)}
                >
                    {currencyList.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                </select>

                <button className="converter-btn" onClick={handleConvert}>
                    Convert
                </button>

            </div>

            {error && (
                <div className="converter-result" style={{ color: "#ef4444" }}>
                    {error}
                </div>
            )}

            {result !== null && !error && (
                <div className="converter-result">
                    Result: {currencySymbols[to] || ""} {result.toFixed(2)} {to}
                </div>
            )}

    </div>

  </div>

  <div className="currency-info-section">

    <div className="currency-info-card">
      <img src="/img1.png" alt="currency exchange"/>
      <h3>Choose Your Base Currency</h3>
      <p>Select the currency you want to convert from. Easily pick from multiple international currencies before performing the conversion.</p>
    </div>

    <div className="currency-info-card">
      <img src="/img2.png" alt="money transfer"/>
      <h3>Select Target Currency</h3>
      <p>Pick the currency you want to convert into. The converter allows quick switching between global currencies for accurate calculations.</p>
    </div>

    <div className="currency-info-card">
      <img src="/img3.png" alt="global finance"/>
      <h3>Instant Conversion Result</h3>
      <p>Enter the amount and instantly view the converted value using real-time exchange rates.</p>
    </div>

    </div>

    </div>
</PageWrapper>
);
}

export default CurrencyExchanger;