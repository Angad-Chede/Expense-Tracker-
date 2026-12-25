const expenses = [
  [
    "Groceries",
    /\b(grocer\w*|supermarket|blinkit|zepto|instamart|big ?basket|dmart|d mart|fresh mart|reliance fresh|jiomart|kirana|vegetables|milk)\b/,
  ],
  [
    "Food & Dining",
    /\b(swiggy|zomato|restaurant|cafe|coffee|starbucks|domino\w*|pizza|mcdonald\w*|kfc|dining|food|lunch|dinner|breakfast|bakery|biryani|chai|snacks)\b/,
  ],
  [
    "Transport",
    /\b(uber|ola|rapido|irctc|metro|railway\w*|taxi|petrol|diesel|fuel|fastag|parking|toll|bus|indigo|makemytrip|redbus|hpcl|bpcl|iocl)\b/,
  ],
  [
    "Health",
    /\b(pharma\w*|medical\w*|medicine\w*|hospital|clinic|doctor|dentist|apollo|1mg|netmeds|practo|health\w*)\b/,
  ],
  ["Housing", /\b(rent|rental|maintenance|housing|landlord|society)\b/],
  [
    "Entertainment",
    /\b(netflix|spotify|hotstar|cinema|pvr|inox|movie\w*|bookmyshow|youtube|prime video|gaming)\b/,
  ],
  [
    "Bills",
    /\b(electricity|broadband|airtel|jio|bsnl|vodafone|recharge|wifi|internet|water bill|billpay|bbps|gas bill|insurance|utility|utilities|mobile bill)\b/,
  ],
  [
    "Shopping",
    /\b(amazon|amzn|flipkart|myntra|meesho|ajio|nykaa|shopping|mall|clothing|nike|decathlon|croma)\b/,
  ],
];
const credits = [
  ["Refund", /\b(refund\w*|reversal|reversed|cashback|chargeback)\b/],
  ["Salary", /\b(salary|payroll|wages|stipend|sal credit)\b/],
  ["Freelance", /\b(freelanc\w*|upwork|fiverr|consulting|invoice)\b/],
  ["Investment", /\b(dividend|interest|int pd|mutual fund|zerodha|groww|redemption)\b/],
];

export function suggestCategory(name, income) {
  const text = name.toLowerCase().replace(/[^a-z]+/g, " ");
  return (income ? credits : expenses).find(([, match]) => match.test(text))?.[0] || "Other";
}
