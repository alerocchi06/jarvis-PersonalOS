import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { freeLlmChain } from "@/lib/agents";
import { searchWithGroq } from "@/lib/groqSearch";
import { fetchPageText } from "@/lib/safeFetch";
import { getTimezone } from "@/lib/date";
import { recordApiCall } from "@/lib/store";
import { estimateCost } from "@/lib/apiCost";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";
import {
  normalizeWatchState,
  extractDayMonth,
  isDuplicateAlert,
  classificaInteresseWatch,
  buildWatchlistPrompts,
} from "./ticketWatchPure.js";

export { normalizeWatchState, isDuplicateAlert, classificaInteresseWatch, buildWatchlistPrompts };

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

function normalizeForSearch(text) {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

// Scarica davvero la pagina citata e controlla che dica quello che il
// modello sostiene — non fidarsi della sua parola è l'unica difesa
// rimasta: anche dopo aver richiesto una citazione letterale, il modello
// ha continuato a citare pagine vere ma sbagliate (un'edizione precedente
// dello stesso incontro) come se confermassero la data giusta. Qualunque
// problema (pagina irraggiungibile, timeout, citazione introvabile,
// giorno+mese dell'interesse assente dalla pagina) fa scartare l'avviso:
// meglio un falso negativo (nessun avviso quando ce ne sarebbe uno vero)
// che un altro falso positivo mandato per davvero.
async function verifySource(sourceUrl, sourceQuote, item) {
  // Solo https pubblici, reindirizzamenti ricontrollati, lettura a tetto (lib/safeFetch.js).
  const html = await fetchPageText(sourceUrl);
  if (html === null) return false;
  const pageText = normalizeForSearch(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));

  const quote = normalizeForSearch(sourceQuote);
  // La citazione può differire per spazi/interpunzione minori (il testo
  // HTML spezza le frasi in modi imprevedibili) — un pezzo lungo e
  // distintivo della citazione basta, non serve un match esatto carattere
  // per carattere.
  const quoteFragment = quote.length > 40 ? quote.slice(0, Math.floor(quote.length * 0.7)) : quote;
  if (quoteFragment.length < 10 || !pageText.includes(quoteFragment)) return false;

  // La data dentro la CITAZIONE, non solo da qualche parte nella pagina —
  // visto in produzione: una pagina di ticketing può nominare più date
  // diverse nella stessa frase o in frasi vicine (il giorno della gara e,
  // separatamente, il giorno di fine vendita, spesso quello prima), quindi
  // "la pagina contiene 18 ottobre" non basta a dire che la citazione
  // scelta dal modello parli davvero di quel giorno.
  const itemDate = extractDayMonth(item);
  if (itemDate) {
    const dateNeedle = normalizeForSearch(`${itemDate.day} ${itemDate.month}`);
    if (!quote.includes(dateNeedle)) return false;
  }

  return true;
}

// Un solo giro di ricerca web per voce in lista, una volta al giorno (lo
// stesso cron di avvisi biglietti/Gmail). "Incarichi → tieni d'occhio"
// nell'app usa questa stessa funzione per qualunque voce.
export async function checkWatchlistItem(item, previousState, { favoriteTeam = null } = {}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const groqCfg = freeLlmChain(process.env).find((c) => c.provider === "groq");
  if (!apiKey && !groqCfg) return null;
  const known = normalizeWatchState(previousState);
  const lastKnownSummary = known.summary;

  const client = apiKey ? new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 }) : null;
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

  const todayLabel = new Date().toLocaleDateString("it-IT", {
    timeZone: getTimezone(),
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const { system, userMessage } = buildWatchlistPrompts(item, {
    todayLabel,
    favoriteTeam,
    lastKnownSummary,
    sentAlerts: known.alerts,
  });

  // Il controllo vero, uguale per qualunque modello abbia cercato: legge il
  // JSON, scarta gli avvisi senza fonte, con un giorno della settimana o la
  // cui pagina non conferma la citazione. `rejected` = il modello credeva
  // di aver trovato una notizia e il filtro l'ha bocciata.
  async function evaluate(text) {
    const parsed = extractJson(text);
    if (!parsed) return { result: null, rejected: false };

    const sourceUrl = typeof parsed.sourceUrl === "string" ? parsed.sourceUrl.trim() : "";
    const sourceQuote = typeof parsed.sourceQuote === "string" ? parsed.sourceQuote.trim() : "";
    // Senza una fonte precisa E una citazione letterale non è verificabile
    // — capitato in produzione: dettagli plausibili (posti, prezzo,
    // orario) presi da una pagina vera ma su un'altra partita/edizione
    // dello stesso evento. Il filtro vero è qui, non nel modello:
    // "alertWorthy: true" da solo non basta più a far partire un avviso.
    const hasSource = /^https?:\/\//.test(sourceUrl) && sourceQuote.length >= 10;
    // Il divieto di scrivere un giorno della settimana "salvo copiarlo
    // letteralmente" (vedi il prompt sopra) non ha retto da solo: lo
    // stesso interesse, girato due volte di seguito, una volta ha scritto
    // "sabato 18 ottobre" (falso: il 18 ottobre 2026 è domenica) fidandosi
    // di una pagina vera ma di un'altra stagione, un'altra volta si è
    // fermato onestamente. Non lasciato più al giudizio del modello: un
    // giorno della settimana in alertText scarta l'avviso, senza eccezioni.
    const WEEKDAY_RE = /\b(lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)\b/i;
    const alertTextRaw = typeof parsed.alertText === "string" ? parsed.alertText.trim() : "";
    if (WEEKDAY_RE.test(alertTextRaw)) {
      console.error(`incarico "tieni d'occhio" "${item}": avviso scartato, contiene un giorno della settimana: "${alertTextRaw}"`);
    }
    let alert = parsed.alertWorthy === true && hasSource && alertTextRaw && !WEEKDAY_RE.test(alertTextRaw) ? alertTextRaw : null;
    // L'ultimo controllo, quello vero: la pagina scaricata deve contenere
    // davvero la citazione e, se l'interesse nomina un giorno+mese, anche
    // quello — non basta che il modello dica di averli trovati insieme.
    if (alert && !(await verifySource(sourceUrl, sourceQuote, item))) {
      console.error(`incarico "tieni d'occhio" "${item}": avviso scartato, la pagina citata (${sourceUrl}) non conferma la citazione o la data`);
      alert = null;
    }
    const rejected = parsed.alertWorthy === true && !alert;
    const alertKey = typeof parsed.alertKey === "string" ? parsed.alertKey.trim().slice(0, 80) : "";
    return {
      rejected,
      result: {
        summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 500) : lastKnownSummary,
        // Il filtro vero è qui, non nel modello: se somiglia a un avviso già
        // mandato, non parte — qualunque cosa abbia deciso il modello.
        alert: alert && !isDuplicateAlert(alert, alertKey, known.alerts) ? alert : null,
        alertKey,
        sourceUrl: alert ? sourceUrl : null,
      },
    };
  }

  // 1) Ricerca gratuita di Groq (dati pubblici, nessuna privacy in gioco).
  //    Se non trova niente di nuovo, finisce qui: costo zero. Se trova una
  //    notizia che il filtro boccia, o risponde male, o non è disponibile,
  //    2) un secondo parere a pagamento con la ricerca di Claude — spesa
  //    solo nei casi dubbi, non a ogni controllo.
  const free = groqCfg;
  if (free) {
    try {
      const groq = new OpenAI({ apiKey: free.apiKey, baseURL: free.baseURL, timeout: 45000, maxRetries: 0 });
      const found = await searchWithGroq({ client: groq, model: free.model, system, user: userMessage, appendSources: false });
      recordApiCall({ kind: "tieni-docchio-gratis:groq", inputTokens: found.usage.inputTokens, outputTokens: found.usage.outputTokens, webSearches: found.searches, costUsd: 0 }).catch(() => {});
      const ev = await evaluate(found.text);
      if (ev.result && !ev.rejected) return ev.result;
      if (!apiKey) return ev.result;
      console.error(`incarico "tieni d'occhio" "${item}": risposta gratuita non utilizzabile o bocciata, chiedo un secondo parere a Claude`);
    } catch (error) {
      console.error(`incarico "tieni d'occhio" "${item}": ricerca gratuita non disponibile, ripiego su Claude:`, error?.message || error);
    }
  }

  if (!client) return null;
  try {
    const response = await client.messages.create({
      model,
      max_tokens: 1024,
      ...senzaPensiero(model),
      system,
      messages: [{ role: "user", content: userMessage }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
    });

    // Registrato subito dopo la chiamata vera, non nel finally: qui si sa
    // già l'uso esatto (response.usage) — un log solo per il tentativo
    // riuscito, non per un errore prima ancora di arrivare al modello.
    recordApiCall({
      kind: "tieni-docchio",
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
    return (await evaluate(text)).result;
  } catch (error) {
    console.error(`incarico "tieni d'occhio" "${item}": ricerca web fallita:`, error);
    return null;
  }
}
