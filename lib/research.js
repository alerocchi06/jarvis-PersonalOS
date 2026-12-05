import Anthropic from "@anthropic-ai/sdk";
import { getTimezone } from "@/lib/date";
import { recordApiCall } from "@/lib/store";
import { estimateCost } from "@/lib/apiCost";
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

// Incarico "cercami": una ricerca web sola, non ripetuta — a differenza
// di lib/ticketWatch.js (che controlla ogni giorno e parla solo quando
// cambia qualcosa), questa risponde subito, una volta, e l'incarico si
// chiude. Stesso strumento (web_search), scopo diverso: qui non c'è
// "novità rispetto a ieri" da valutare, solo "trova la risposta migliore
// che riesci, ora".
export async function runResearch(query) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

  // Vedi lib/ticketWatch.js per il perché: senza un "oggi" esplicito il
  // modello ha sbagliato giorni della settimana su date future, visto in
  // produzione.
  const todayLabel = new Date().toLocaleDateString("it-IT", {
    timeZone: getTimezone(),
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const system = `Cerchi sul web per rispondere a una richiesta concreta dell'utente — trovare un servizio, un prodotto, un'opzione tra cui scegliere. Non è una domanda da enciclopedia: cerca cose reali e verificabili (nomi, indirizzi, link, recensioni), non un saggio.

Oggi è ${todayLabel}. Usa questa data come punto fermo per qualunque calcolo di giorni della settimana o di date relative ("il prossimo weekend", "tra due settimane") — non calcolarlo a mente e non fidarti del giorno della settimana scritto in una pagina se non coincide con quello vero per quella data.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{"summary": "1-2 frasi con la risposta in sintesi", "options": ["opzione 1 con un dettaglio utile (dove, quanto, perché) e, tra parentesi in fondo, il link della pagina da cui viene", "opzione 2...", "opzione 3..."]}

Regole:
- Al massimo 4 opzioni, tutte concrete e trovate davvero sul web — mai inventate.
- Ogni dettaglio concreto in un'opzione (un prezzo, un orario, una disponibilità) deve venire da una pagina che hai letto davvero con la ricerca, con il link a fine opzione — mai un valore plausibile ma non trovato scritto da nessuna parte, nemmeno per completare un'informazione parziale. Un'opzione senza link verificabile non va scritta.
- Se la ricerca non trova nulla di specifico, dillo onestamente in "summary" e lascia "options" vuoto — non riempirlo con generici.
- Scrivi in italiano, breve e diretto, come diresti a un amico che ti ha chiesto un favore.`;

  try {
    const response = await client.messages.create({
      model,
      max_tokens: 1024,
      ...senzaPensiero(model),
      system,
      messages: [{ role: "user", content: `Trovami questo: "${query}"` }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }],
    });

    recordApiCall({
      kind: "cercami",
      inputTokens: response.usage?.input_tokens || 0,
      outputTokens: response.usage?.output_tokens || 0,
      webSearches: response.usage?.server_tool_use?.web_search_requests || 0,
      costUsd: estimateCost({
        inputTokens: response.usage?.input_tokens || 0,
        outputTokens: response.usage?.output_tokens || 0,
        webSearches: response.usage?.server_tool_use?.web_search_requests || 0,
      }),
    }).catch(() => {});

    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    if (!parsed) return null;

    return {
      summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 500) : "",
      options: Array.isArray(parsed.options) ? parsed.options.slice(0, 4).map((o) => String(o).slice(0, 300)) : [],
    };
  } catch (error) {
    console.error(`incarico "cercami" "${query}": ricerca web fallita:`, error);
    return null;
  }
}
