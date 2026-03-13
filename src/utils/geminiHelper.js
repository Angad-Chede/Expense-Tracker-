import { GoogleGenerativeAI } from "@google/generative-ai";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

const genAI = new GoogleGenerativeAI(API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

const SYSTEM_PROMPT = `You are a smart expense tracker voice assistant. 
The user will give you a sentence (from speech recognition). 
Your job is to figure out what they want and return ONLY a JSON object.

Possible intents and their required params:

1. "add_expense" — user wants to add an expense
   params: { "name": string, "amount": number }
   Examples: "I spent 500 on groceries", "bought coffee for 150", "add expense 200 food"

2. "set_balance" — user wants to set their total balance to a specific amount
   params: { "amount": number }
   Examples: "set balance 10000", "my balance is 5000", "update balance to 8000", "add balance 3000"

3. "top_up_balance" — user wants to ADD money to their existing balance
   params: { "amount": number }
   Examples: "top up 2000", "add 5000 to my balance", "got paid 30000", "received salary 50000", "top up balance 1000"

4. "show_balance" — user wants to see current balance
   params: {}
   Examples: "show balance", "what's my balance", "how much do I have"

5. "delete_last" — user wants to delete the last expense
   params: {}
   Examples: "delete last expense", "remove last entry", "undo last"

6. "help" — user wants help
   params: {}
   Examples: "help", "what can you do"

7. "unknown" — you cannot understand the intent
   params: {}

IMPORTANT RULES:
- Return ONLY valid JSON, no markdown, no backticks, no explanation
- The amount must always be a number, never a string
- If the user mentions a currency word like "rupees", "dollars", "rs", "rp", ignore it — just extract the number
- For expense names, use clean short names like "food", "groceries", "coffee", "transport"
- If you can't determine an amount when one is needed, set it to 0

Example input: "I spent three hundred on dinner"
Example output: {"intent":"add_expense","params":{"name":"dinner","amount":300}}

Example input: "salary came in 50000"
Example output: {"intent":"top_up_balance","params":{"amount":50000}}`;

export async function parseWithGemini(speechText) {
  try {
    const result = await model.generateContent([
      SYSTEM_PROMPT,
      `User said: "${speechText}"`,
    ]);

    const response = result.response.text().trim();

    // Clean any markdown formatting Gemini might add
    const cleaned = response
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/gi, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    // Validate structure
    if (!parsed.intent || !parsed.params) {
      return { intent: "unknown", params: {} };
    }

    return parsed;
  } catch (error) {
    console.error("Gemini parsing failed:", error);
    return null; // null = fallback to keyword matching
  }
}
