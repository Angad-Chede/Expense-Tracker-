import { readDelimited, tableFrom, columns, parseDate } from "./statement.js";

// Group text fragments by printed baseline. Keep their horizontal positions so
// empty withdrawal/deposit cells don't shift the balance into the amount column.
function linesOf(items) {
  const lines = [];
  const pieces = items
    .filter((item) => item.str?.trim())
    .map((item) => ({
      x: item.transform[4],
      end: item.transform[4] + item.width,
      y: item.transform[5],
      text: item.str.trim(),
    }))
    .sort((a, b) => b.y - a.y);
  for (const piece of pieces) {
    if (!lines.length || Math.abs(lines.at(-1)[0].y - piece.y) > 2.5) lines.push([]);
    lines.at(-1).push(piece);
  }
  return lines.map((line) => {
    const cells = [];
    for (const piece of line.sort((a, b) => a.x - b.x)) {
      const prev = cells.at(-1);
      if (prev && piece.x - prev.end < 4) {
        prev.text += (piece.x - prev.end < 1 ? "" : " ") + piece.text;
        prev.end = Math.max(prev.end, piece.end);
      } else cells.push(piece);
    }
    return cells;
  });
}

export function pdfTable(pages) {
  let layout, map;
  const rows = [];
  for (const page of pages) {
    for (const line of linesOf(page)) {
      const labels = line.map((c) => c.text);
      const fields = columns(labels);
      if (
        fields.date != null &&
        fields.name != null &&
        (fields.amount != null || (fields.credit != null && fields.debit != null))
      ) {
        if (!layout) rows.push(labels);
        if (layout && JSON.stringify(fields) !== JSON.stringify(map))
          throw Error("Multiple PDF layouts found. Use one account at a time or export CSV.");
        layout = line;
        map = fields;
        continue;
      }
      if (!layout) continue;
      const row = layout.map(() => "");
      for (const cell of line) {
        const center = (cell.x + cell.end) / 2;
        let index = 0;
        while (index < layout.length - 1 && center >= (layout[index].end + layout[index + 1].x) / 2)
          index++;
        row[index] = (row[index] + " " + cell.text).trim();
      }
      if (
        parseDate(row[map.date]) ||
        parseDate(row[map.date], "mdy") ||
        /\d/.test(row[map.amount] || row[map.debit] || row[map.credit] || "")
      ) {
        rows.push(row);
      } else if (rows.length > 1 && row[map.name] && !row[map.date]) {
        const ref = row[map.name].match(/(?:UTR|UPI transaction ID|UPI ref(?:erence)?)[:\s-]*(\d{12})/i);
        if (ref) rows.at(-1)[map.name] += " UTR " + ref[1];
      }
    }
  }
  if (rows.length < 2)
    throw Error(
      "No readable transaction table found. For scans or complex layouts, export CSV or XLSX.",
    );
  return tableFrom(rows);
}

async function readPdf(file, password) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
  ).default;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    password,
    isEvalSupported: false,
    disableFontFace: true,
    useWorkerFetch: false,
  });
  const pages = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 100) throw Error("Choose a PDF with up to 100 pages.");
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      pages.push(items);
      page.cleanup();
    }
    return pdfTable(pages);
  } finally {
    await task.destroy();
  }
}

export async function readStatement(file, password) {
  if (file.size > 10 * 1024 * 1024) throw Error("Choose a file smaller than 10 MB.");
  if (!file.size) throw Error("The file is empty.");
  if (/\.pdf$/i.test(file.name)) return [await readPdf(file, password)];
  if (/\.xlsx$/i.test(file.name)) {
    const { default: excel } = await import("read-excel-file/browser");
    const sheets = await excel(file, { worker: false });
    const tables = [];
    for (const sheet of sheets) {
      if (!sheet.data.some((row) => row.length >= 3)) continue;
      tables.push({ ...tableFrom(sheet.data), title: sheet.sheet });
    }
    if (!tables.length) throw Error("No transaction sheet found. Try CSV.");
    return tables.sort((a, b) => b.score - a.score);
  }
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw Error("Save as CSV, XLSX or a text-based PDF first.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : "utf-8";
  return [readDelimited(new TextDecoder(encoding).decode(bytes))];
}
