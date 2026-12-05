// Legge un documento (la foto, o il testo di un PDF) con il modello e restituisce i dati utili, già ripuliti
// (lib/documenti.js). Niente scrittura qui: chi chiama decide cosa farne. Parte SOLO da un pulsante (carichi un documento),
// mai da sola — come ogni altra chiamata al modello (regola della casa).
import Anthropic from "@anthropic-ai/sdk";
import { sanificaDocumento } from "@/lib/documenti";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

const ISTRUZIONI = `Sei un assistente che legge documenti italiani (bollette, scontrini, fatture, biglietti, appuntamenti medici, referti, contratti) da una foto o dal testo di un PDF. Rispondi SOLO con un oggetto JSON, senza altro testo, con questi campi:
- "tipo": uno tra "scontrino", "bolletta", "fattura", "biglietto", "appuntamento", "referto", "contratto", "altro"
- "titolo": un titolo breve (es. "Bolletta luce ottobre", "Concerto Muse", "Analisi del sangue")
- "emittente": chi l'ha emesso (azienda, ospedale, locale) oppure null
- "importo": il totale in euro come numero (es. 87.5) oppure null se non c'è
- "data": la data del documento o dell'evento, AAAA-MM-GG, oppure null
- "scadenza": la data entro cui pagare o rinnovare, AAAA-MM-GG, SOLO se è scritta nel documento, altrimenti null
- "ora": l'ora dell'evento HH:MM oppure null
- "riassunto": una o due frasi in italiano su cosa dice il documento (per un referto: l'esito in parole semplici, senza dare consigli medici).
Non inventare: se un dato non si legge, metti null.`;

function estraiJson(raw) {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a === -1 || b < a) return null;
  try { return JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
}

// contenuto: { base64Image, mediaType } oppure { testo }
export async function analizzaDocumento(contenuto) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { errore: "Manca la chiave del modello per leggere i documenti." };
  const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
  const parti = contenuto.base64Image
    ? [{ type: "image", source: { type: "base64", media_type: contenuto.mediaType, data: contenuto.base64Image } }, { type: "text", text: "Leggi questo documento." }]
    : [{ type: "text", text: `Testo del documento:\n\n${String(contenuto.testo || "").slice(0, 12000)}` }];
  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    max_tokens: 700,
    ...senzaPensiero(process.env.ANTHROPIC_MODEL || DEFAULT_MODEL),
    system: ISTRUZIONI,
    messages: [{ role: "user", content: parti }],
  });
  const raw = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const doc = sanificaDocumento(estraiJson(raw));
  return doc ? { doc } : { errore: "Non sono riuscito a capire che documento è." };
}
