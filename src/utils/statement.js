import Papa from "papaparse";
import { dateKey } from "./planner.js";
import { suggestCategory } from "./categories.js";

const clean = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
const normalized = (value) =>
  clean(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const headings = {
  date: /^(?:date|txndate|trandate|transactiondate|transactiondatetime|postingdate|posteddate|dateandtime|datetime|valuedate|transactionposteddate|transdate|transactiondateandtime|dateoftransaction|txndatetime)$/,
  name: /^(?:description|narration|particulars|transactiondetails?|txndetails?|details|remarks?|transactionremarks|transactiondescription|payee|merchant|merchantname|name|memo|transactionparticulars|transactionnarration|txndescription|txnremarks|transaction|tranparticulars)$/,
  debit: /^(?:debit|dr|withdrawal|withdraw|debits|withdrawals|paidout|moneyout)(?:amount|amt)?(?:dr)?$/,
  credit: /^(?:credit|cr|deposit|credits|deposits|paidin|moneyin)(?:amount|amt)?(?:cr)?$/,
  amount: /^(?:amount|transactionamount|txnamount|amt|signedamount|amountdrcr)$/,
  type: /^(?:type|transactiontype|txntype|drcr|crdr|debitcredit|creditdebit|direction|drcrflag)$/,
  reference:
    /^(?:chqref|chequeref|ref|reference|transactionid|txnid|utr|upiref|upitransactionid|rrn|bankref|cheque|chq|refnochequeno|chqrefno|transactionref|transactionreference)(?:no|num|number|id|refno|reference|referenceno|referencenumber)?$/,
  status: /^(?:status|transactionstatus|txnstatus)$/,
  currency: /^(?:currency|currencycode|ccy)$/,
};

export function columns(header) {
  const result = {};
  header.forEach((cell, i) => {
    const label = normalized(
      clean(cell).replace(/\b(?:in\s+)?(?:inr|rs|rupees|usd|gbp|eur)\b[.)\]]*$/i, ""),
    );
    for (const [key, pattern] of Object.entries(headings)) {
      if (pattern.test(label) && (result[key] == null || (key === "date" && label !== "valuedate"))) {
        result[key] = i;
      }
    }
  });
  return result;
}

export function tableFrom(rows) {
  const sample = rows.slice(0, 100);
  let best = -1,
    index = -1;
  sample.forEach((row, i) => {
    const fields = columns(row);
    const score =
      Object.keys(fields).length +
      (fields.date != null ? 3 : 0) +
      (fields.name != null ? 2 : 0) +
      (fields.debit != null || fields.amount != null || fields.credit != null ? 3 : 0);
    if (row.length >= 3 && score > best) {
      best = score;
      index = i;
    }
  });
  if (index < 0 || rows[index].length > 100)
    throw Error("No table found. Choose an export with column headings.");
  if (rows.length > 11000) throw Error("Choose a shorter statement of up to 10,000 rows.");
  return { rows, index, score: best };
}

export function readDelimited(text) {
  const options = [",", "\t", ";", "|"].map((delimiter) => {
    const preview = Papa.parse(text, { delimiter, preview: 100, skipEmptyLines: "greedy" });
    try {
      return { delimiter, score: tableFrom(preview.data).score };
    } catch {
      return { delimiter, score: -1 };
    }
  });
  const { delimiter } = options.sort((a, b) => b.score - a.score)[0];
  const result = Papa.parse(text, { delimiter, skipEmptyLines: "greedy" });
  if (result.errors.length) throw Error("Broken CSV quotes. Export a fresh file or save it as XLSX.");
  return tableFrom(result.data);
}

const monthNames = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function parseDate(value, order = "dmy") {
  if (value instanceof Date && Number.isFinite(+value)) return value.toISOString().slice(0, 10);
  const match = clean(value).match(
    /^(\d{1,4}|[a-z]{3,9})[-/ .](\d{1,2}|[a-z]{3,9})[,-/ .]+\s*(\d{2,4})(?:[T ,]+\d{1,2}:\d\d(?::\d\d)?(?:\.\d+)?(?:\s*[ap]m|Z)?)?$/i,
  );
  if (!match) return "";
  let [, d, m, y] = match;
  if (d.length === 4 && /^\d+$/.test(d)) [y, d] = [d, y];
  else if (/^[a-z]/i.test(d) || (order === "mdy" && !isNaN(m))) [d, m] = [m, d];
  if (isNaN(m)) m = monthNames.indexOf(m.toLowerCase().slice(0, 3)) + 1;
  if (y.length === 2) y = "20" + y;
  const iso = [y, String(m).padStart(2, "0"), d.padStart(2, "0")].join("-");
  const date = new Date(iso + "T00:00:00Z");
  return Number(y) >= 1900 && Number.isFinite(+date) && date.toISOString().startsWith(iso) ? iso : "";
}

function direction(value) {
  const label = normalized(value);
  if (/^(cr|credit|credited|deposit|received|income|in|c)$/.test(label)) return true;
  if (/^(dr|debit|debited|withdrawal|paid|sent|expense|out|d)$/.test(label)) return false;
  return null;
}

function money(value, currency) {
  let text = clean(value);
  if (/^(?:|[-–—]+|n\/a)$/i.test(text)) return { amount: 0 };
  const marker = text.match(/₹|\$|€|£|inr|usd|gbp|eur|rs\.?/i)?.[0]?.toLowerCase();
  if (
    marker &&
    ({ "₹": "inr", $: "usd", "£": "gbp", "€": "eur", rs: "inr", "rs.": "inr" }[marker] || marker) !==
      currency.toLowerCase()
  )
    throw Error("Different currency");
  text = text
    .replace(/₹|\$|€|£|inr|usd|gbp|eur|rs\.?/i, "")
    .trim()
    .replace(/^−/, "-")
    .replace(/^([+-])\s+/, "$1");
  const suffix = text.match(/\s*\(?(cr|dr|credit|debit)\)?\.?$/i);
  if (suffix) text = text.slice(0, suffix.index).trim();
  if (/^\(.*\)$/.test(text)) text = "-" + text.slice(1, -1);
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(text))
    throw Error("Invalid amount");
  const number = Number(text.replaceAll(",", ""));
  if (Math.abs(number) > 99999999999) throw Error("Amount too large");
  const flag = suffix ? direction(suffix[1]) : null;
  if (number < 0 && flag === true) throw Error("Conflicting signs");
  return { amount: Math.abs(number), negative: number < 0, flag };
}

function readAmount(get, map, currency, positiveExpense) {
  if (map.amount == null) {
    const debit = money(get("debit"), currency),
      credit = money(get("credit"), currency);
    if (
      !!debit.amount === !!credit.amount ||
      (credit.amount && (credit.negative || credit.flag === false)) ||
      (debit.amount && debit.flag === true)
    )
      throw Error("Check debit and credit");
    return { income: !!credit.amount, amount: credit.amount || debit.amount };
  }
  const { amount, negative, flag } = money(get("amount"), currency);
  const type = direction(get("type"));
  if (!amount || (get("type") && type == null && flag == null)) throw Error("Check amount or direction");
  if ((type != null && flag != null && type !== flag) || (negative && type === true))
    throw Error("Conflicting directions");
  const sent = /^(?:paid to|sent to|payment to|upi[ /-]+dr\b)/i.test(get("name"));
  const received = /^(?:received from|money received|upi[ /-]+cr\b)/i.test(get("name"));
  if ((sent && (type ?? flag) === true) || (received && (negative || (type ?? flag) === false)))
    throw Error("Conflicting directions");
  return { amount, income: type ?? flag ?? (received || (!sent && !negative && !positiveExpense)) };
}

export function parseRows(
  table,
  map,
  order = "dmy",
  currency = "INR",
  today = dateKey(new Date()),
  positiveExpense = false,
) {
  if (
    map.date == null ||
    map.name == null ||
    (map.amount == null && map.debit == null && map.credit == null)
  )
    throw Error("Choose date, description and amount columns.");
  const fields = Object.values(map).filter((value) => value != null);
  if (new Set(fields).size !== fields.length) throw Error("Use a different column for each field.");
  const header = table.rows[table.index];
  for (const index of [map.amount, map.debit, map.credit]) {
    const code = clean(header[index]).match(/\b(INR|USD|GBP|EUR)\b/i)?.[1];
    if (code && code.toUpperCase() !== currency) throw Error("Statement and ledger currencies differ.");
  }
  const rows = [],
    skipped = [];
  for (let i = table.index + 1; i < table.rows.length; i++) {
    const record = table.rows[i];
    const get = (key) => clean(record[map[key]]);
    if (
      !record.some((cell) => clean(cell)) ||
      (get("date") === clean(header[map.date]) && get("name") === clean(header[map.name]))
    )
      continue;
    try {
      if (record.slice(header.length).some((cell) => clean(cell))) throw Error("Extra columns");
      const date = parseDate(record[map.date], order);
      if (!date || date > today) throw Error("Missing, future or invalid date");
      const raw = get("name");
      if (!raw || /^(?:opening|closing|brought forward|carried forward|total|balance b\/f)\b/i.test(raw))
        throw Error("Missing description or summary");
      if (get("currency") && get("currency").toUpperCase() !== currency)
        throw Error("Different currency");
      if (
        (get("status") &&
          !/^(success(?:ful)?|completed|posted|settled|processed|cleared|paid)$/i.test(get("status"))) ||
        /\b(failed|pending|declined|cancelled|unsuccessful)\b/i.test(raw)
      )
        throw Error("Unconfirmed payment");
      const { amount, income } = readAmount(get, map, currency, positiveExpense);
      const ref = normalized(get("reference"));
      const utr = raw.match(/(?:\b(?:upi|utr|rrn)\b.{0,60}?\b)(\d{12})\b/i)?.[1];
      const reference = (
        utr ||
        (ref.length >= 6 && /\d/.test(ref) && !/^[\d.]+e[+-]\d+$/i.test(get("reference")) ? ref : "")
      ).replace(/^0+/, "");
      const name =
        raw
          .replace(/[\w.-]+@[\w.-]+/g, " ")
          .replace(/\d{6,}/g, " ")
          .replace(/\s+/g, " ")
          .replace(/[-/:\s]+$/, "")
          .trim()
          .slice(0, 65) || "Bank transfer";
      rows.push({
        row: i + 1,
        date,
        amount,
        name,
        income,
        reference,
        category: suggestCategory(raw, income),
        review:
          /\b(self|own account|internal transfer|contra|reversal|refund|reversed|credit card payment)\b/i.test(
            raw,
          ),
      });
    } catch (error) {
      skipped.push({ row: i + 1, reason: error.message });
    }
  }
  if (rows.length > 10000) throw Error("Choose a shorter date range.");
  return { rows, skipped };
}
