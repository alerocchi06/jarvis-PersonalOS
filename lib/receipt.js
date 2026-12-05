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

function sanitizeItems(parsed) {
  if (!parsed || !Array.isArray(parsed.items)) return [];
  return parsed.items
    .map((item) => {
      const description = typeof item?.description === "string" ? item.description.trim() : "";
      const amount = Number(item?.amount);
      if (!description || !Number.isFinite(amount) || amount <= 0) return null;
      return { description, amount: Math.round(amount * 100) / 100, durevole: item?.durevole === true };
    })
    .filter(Boolean);
}

// Legge uno scontrino da una foto e ne estrae le righe di spesa — niente
// scrittura qui, solo lettura dell'immagine: chi chiama decide se e come
// registrarle (Parte 6, come ogni altra chiamata al modello: parte da un
// pulsante, mai da sola).
export async function scanReceipt(base64Image, mediaType) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { items: [], merchant: null };

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 1000,
      ...senzaPensiero(model),
      system:
        'Sei un assistente che legge scontrini fotografati, spesso storti o poco nitidi. Estrai ogni riga di spesa leggibile con la sua descrizione e il suo importo in euro. Se non riesci a separare le righe, restituisci una sola voce con il totale e il nome del negozio come descrizione. Ignora sconti, resto e subtotali intermedi — solo le voci vere e il nome del negozio. Per ogni voce valorizza anche "durevole": true se è un oggetto fisico che dura nel tempo e ha senso tenerne traccia per la garanzia (elettronica, elettrodomestici, mobili, utensili, abbigliamento, attrezzatura) — false per cibo, bevande, servizi, biglietti o qualunque consumabile. Rispondi SOLO in JSON: {"merchant": "nome del negozio o null", "items": [{"description": "...", "amount": numero, "durevole": true o false}]}.',
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64Image } },
            { type: "text", text: "Leggi questo scontrino." },
          ],
        },
      ],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    return {
      merchant: typeof parsed?.merchant === "string" ? parsed.merchant.trim() : null,
      items: sanitizeItems(parsed),
    };
  } catch {
    return { items: [], merchant: null };
  }
}
