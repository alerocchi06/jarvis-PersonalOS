import ExcelJS from "exceljs";
import Anthropic from "@anthropic-ai/sdk";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Legge il file (xlsx o csv) e trasforma ogni foglio in una griglia di testo
// (Parte 5.8). Nessuno schema atteso: il file può avere qualunque forma.
export async function readSpreadsheetGrids(filePath) {
  const workbook = new ExcelJS.Workbook();
  const grids = {};

  if (filePath.toLowerCase().endsWith(".csv")) {
    const worksheet = await workbook.csv.readFile(filePath);
    grids[worksheet.name || "foglio"] = sheetToGrid(worksheet);
    return grids;
  }

  await workbook.xlsx.readFile(filePath);
  workbook.eachSheet((worksheet) => {
    grids[worksheet.name] = sheetToGrid(worksheet);
  });
  return grids;
}

function sheetToGrid(worksheet) {
  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values.slice(1); // ExcelJS mette un vuoto in posizione 0
    rows.push(values.map((v) => cellToText(v)));
  });
  return rows;
}

function cellToText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (value.text) return value.text;
    if (value.result !== undefined) return String(value.result);
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return "";
  }
  return String(value);
}

function gridsToText(grids) {
  return Object.entries(grids)
    .map(([name, rows]) => {
      const body = rows.map((row) => row.join(" | ")).join("\n");
      return `Foglio: ${name}\n${body}`;
    })
    .join("\n\n---\n\n");
}

// Manda tutto al modello con un'istruzione sola (Parte 5.8): estrai
// patrimonio, valuta, data di riferimento e categorie. Il modello legge il
// foglio come lo leggerebbe una persona — un parser non reggerebbe la storia
// di un foglio personale.
export async function extractFinanceSnapshot(grids) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY mancante: serve anche per leggere il foglio");
  }

  const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const text = gridsToText(grids).slice(0, 100000);

  const response = await client.messages.create({
    model,
    max_tokens: 1500,
    ...senzaPensiero(model),
    system:
      'Ricevi il contenuto grezzo di un foglio di calcolo personale, foglio per foglio, come griglie di testo separate da " | ". Estrai: patrimonio netto totale, valuta, data di riferimento e un elenco di categorie (nome, valore, tipo: liquidita, investito o debito). Non contare due volte gli stessi importi tra un foglio di riepilogo e i fogli di dettaglio che lo compongono. Se una tabella ha una serie storica per data, usa solo la riga più recente. Se trovi ambiguità nel foglio, segnalale nel campo note; se non ce ne sono, note è una stringa vuota. Rispondi SOLO in JSON con questa forma esatta: {"netWorth": numero, "currency": "EUR", "referenceDate": "AAAA-MM-GG", "categories": [{"name": "...", "value": numero, "type": "liquidita" | "investito" | "debito"}], "note": "..."}',
    messages: [{ role: "user", content: text }],
  });

  const raw = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const parsed = extractJson(raw);
  if (!parsed || typeof parsed.netWorth !== "number") {
    throw new Error("il modello non ha restituito un patrimonio leggibile");
  }

  return {
    netWorth: parsed.netWorth,
    currency: typeof parsed.currency === "string" ? parsed.currency : "EUR",
    referenceDate: typeof parsed.referenceDate === "string" ? parsed.referenceDate : null,
    categories: Array.isArray(parsed.categories)
      ? parsed.categories
          .filter((c) => c && typeof c.name === "string" && Number.isFinite(Number(c.value)))
          .map((c) => ({ name: c.name, value: Number(c.value), type: c.type || "liquidita" }))
      : [],
    note: typeof parsed.note === "string" ? parsed.note : "",
  };
}
