import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { freeLlmChain } from "@/lib/agents";
import { searchWithGroq } from "@/lib/groqSearch";
import { fetchPageText } from "@/lib/safeFetch";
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

// Lo stato per voce era una stringa (l'ultimo riassunto). Ora è un
// oggetto: il riassunto più l'elenco degli avvisi GIÀ mandati — la sola
// difesa vera contro l'avviso ripetuto (successo con gli Artista Esempio: la stessa
// prevendita segnalata due mattine di fila, perché "è nuovo?" lo decideva
// solo il modello a partire da un riassunto di una frase). Le stringhe
// vecchie si leggono ancora, e diventano oggetti al primo giro.
export function normalizeWatchState(previous) {
  if (previous && typeof previous === "object") {
    return { summary: previous.summary || "", alerts: Array.isArray(previous.alerts) ? previous.alerts : [] };
  }
  // Formato vecchio: solo il riassunto. Quel riassunto è, quasi sempre, la
  // notizia già segnalata (è così che si è arrivati a saperla): conta
  // come avviso già mandato, così la prima mattina dopo l'aggiornamento
  // non la ripete un'altra volta.
  const summary = typeof previous === "string" ? previous : "";
  return { summary, alerts: summary ? [{ text: summary, key: "", at: null }] : [] };
}

const ITALIAN_MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

// Se l'interesse nomina un giorno+mese (es. "juve-inter 18 ottobre"), è
// la data che conta davvero — un evento che si ripete ogni stagione (due
// squadre, un artista in tour) fa trovare facilmente una pagina vera ma
// di un'altra edizione, che parla di un giorno diverso con la stessa
// disinvoltura. Se l'interesse non nomina una data (es. "Artista Esempio tour
// Italia 2027"), torna null: niente da controllare qui, non tutti gli
// interessi riguardano un giorno preciso.
function extractDayMonth(text) {
  const m = (text || "").match(new RegExp(`\\b(\\d{1,2})\\s+(${ITALIAN_MONTHS.join("|")})\\b`, "i"));
  return m ? { day: Number(m[1]), month: m[2].toLowerCase() } : null;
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

function significantWords(text) {
  return new Set(
    (text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

// Un avviso "uguale" a uno già mandato: stessa chiave (quella che il
// modello dà alla notizia, es. "prevendita 25-09-2026") oppure un testo
// che condivide più della metà delle parole significative con uno
// precedente. Approssimato apposta: meglio tacere una variante della
// stessa notizia che ripeterla ogni giorno.
export function isDuplicateAlert(alertText, alertKey, sentAlerts) {
  const key = (alertKey || "").toLowerCase().trim();
  const words = significantWords(alertText);
  for (const prev of sentAlerts || []) {
    if (key && (prev.key || "").toLowerCase().trim() === key) return true;
    const prevWords = significantWords(prev.text);
    if (words.size === 0 || prevWords.size === 0) continue;
    let common = 0;
    for (const w of words) if (prevWords.has(w)) common++;
    const overlap = common / Math.min(words.size, prevWords.size);
    if (overlap >= 0.6) return true;
  }
  return false;
}

// Un solo giro di ricerca web per voce in lista, una volta al giorno (lo
// stesso cron di avvisi biglietti/Gmail) — non un servizio che controlla
// in tempo reale, un modello che ogni giorno guarda "è cambiato qualcosa
// da ieri?" e avvisa solo quando sì. Onesto per costruzione: dipende dal
// fatto che il web abbia già scritto la notizia — non inventa nulla che
// non abbia trovato, e su un interesse senza sviluppi risponderà
// onestamente "niente di nuovo" ogni giorno, non a caso.
//
// Nato per i biglietti dei concerti (prevendite, tour annunciati), è
// generico per costruzione: qualunque cosa tu voglia che Jarvis segua nel
// tempo e ti dica solo quando succede qualcosa di vero — un prezzo che
// scende sotto una soglia, una disponibilità che si apre, una notizia
// specifica. "Incarichi → tieni d'occhio" nell'app usa questa stessa
// funzione per qualunque voce, i biglietti sono solo il primo caso.
export async function checkWatchlistItem(item, previousState, { favoriteTeam = null } = {}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const groqCfg = freeLlmChain(process.env).find((c) => c.provider === "groq");
  if (!apiKey && !groqCfg) return null;
  const known = normalizeWatchState(previousState);
  const lastKnownSummary = known.summary;

  const client = apiKey ? new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 }) : null;
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

  // Detto esplicitamente, calcolato da codice — non lasciato dedurre al
  // modello: un giorno della settimana sbagliato (visto in produzione, due
  // volte nello stesso avviso) è il segno che il modello lo indovina invece
  // di calcolarlo, specie ragionando su una data futura senza un punto
  // fermo su "oggi" a cui ancorarsi.
  const todayLabel = new Date().toLocaleDateString("it-IT", {
    timeZone: getTimezone(),
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const system = `Cerchi sul web novità su un interesse che l'utente ti ha indicato — un biglietto/prevendita, un prezzo da tenere d'occhio, una disponibilità, una notizia specifica: qualunque cosa lui abbia scritto. Il tuo unico scopo è capire se c'è qualcosa di NUOVO E AZIONABILE rispetto all'ultima volta che hai controllato, secondo quello che l'interesse stesso descrive (una data di prevendita annunciata, un prezzo sceso sotto una soglia che l'utente ha detto, una disponibilità che si apre, un evento specifico accaduto).

Oggi è ${todayLabel}. Usa questa data come punto fermo per capire quanto manca a una scadenza. In alertText non scrivere MAI un giorno della settimana (lunedì, martedì...): un evento che si ripete (due squadre che si affrontano più stagioni, un artista con più tour) fa trovare facilmente una pagina vera ma di un'edizione precedente, con un giorno della settimana giusto per l'anno sbagliato — sembra verificato ma non lo è, e non c'è modo di controllarlo abbastanza da fidarsene. Scrivi solo giorno e mese (es. "18 ottobre"): un avviso con un nome di giorno in alertText viene scartato comunque, qualunque sia la fonte.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{"summary": "una frase breve sullo stato attuale, per ricordartelo al prossimo controllo", "alertWorthy": true o false, "alertKey": "etichetta breve e stabile della notizia (es. 'prevendita 25-09-2026' o 'sceso a 180€'), stringa vuota se alertWorthy è false", "alertText": "cosa dire all'utente se alertWorthy è true, altrimenti stringa vuota", "sourceUrl": "l'URL della pagina precisa da cui viene il dettaglio più importante di alertText, stringa vuota se alertWorthy è false", "sourceQuote": "una frase copiata parola per parola dalla pagina di sourceUrl, quella che contiene il dettaglio più importante di alertText — stringa vuota se alertWorthy è false"}

Regole:
- "alertWorthy" è true SOLO se c'è un'informazione concreta e nuova (una data, un link, un annuncio, un valore che soddisfa una soglia che l'utente ha scritto) che prima non era nel riassunto precedente — mai per "ancora nessuna notizia", mai per la stessa notizia già segnalata ieri.
- Ogni dettaglio concreto in alertText (un numero di posti, un prezzo, un orario, una data) deve venire da una pagina che hai letto davvero con la ricerca — mai un valore plausibile ma non trovato scritto da nessuna parte, nemmeno per "completare" un'informazione parziale. Se hai trovato solo un pezzo dell'informazione (es. la data di apertura vendita ma non il prezzo), scrivi solo quel pezzo — non riempire il resto a intuito.
- Se l'interesse riguarda un'occasione con una data precisa (una partita, un concerto, un evento in un giorno preciso), la pagina che citi deve parlare esplicitamente DI QUELLA data — non di un'edizione diversa dello stesso incontro/evento (visto in produzione: due squadre si affrontano più volte in stagioni e competizioni diverse, e una pagina su un'altra partita tra le stesse squadre NON conferma niente su questa, anche se i dettagli sembrano simili o lo stesso stadio/settore). Se la pagina che hai trovato non nomina la data esatta dell'interesse, non è una fonte valida per quel dettaglio.
- "sourceUrl" è la pagina esatta da cui hai preso il dettaglio più importante — non la home page del sito, non un risultato di ricerca generico. "sourceQuote" è la frase esatta di quella pagina che lo dice, copiata parola per parola dal risultato della ricerca — se non riesci a copiarla parola per parola da quello che hai letto davvero, il dettaglio non è confermato: non scriverlo, e se non ti resta nessun dettaglio concreto confermabile "alertWorthy" è false. Se l'interesse nomina un giorno preciso (es. "18 ottobre"), la frase in "sourceQuote" deve contenere ESSA STESSA quel giorno e mese — una pagina di ticketing nomina spesso più date nella stessa notizia (il giorno della gara/evento, separatamente il giorno di fine vendita) e una citazione che non lo dice esplicitamente non basta a confermare che parli di questa data e non di un'altra. L'utente deve poter controllare da solo quello che gli dici.
- Prima di rispondere, rileggi alertText e verifica che ogni data/giorno della settimana che hai scritto sia coerente con "summary" e con la data di oggi data sopra — una contraddizione tra le due (es. un giorno diverso per la stessa data) è già di per sé un segno che qualcosa è sbagliato: correggila prima di rispondere, non lasciarla.
- Se l'interesse chiede di avvisare solo sotto/sopra una soglia precisa (es. "avvisami se scende sotto 200€"), rispetta quella soglia alla lettera: non è azionabile finché non è raggiunta, anche se il valore è cambiato.
- Ti viene passato l'elenco degli avvisi GIÀ MANDATI all'utente per questo interesse: se la notizia che trovi è la stessa di uno di quelli (anche detta con parole diverse), "alertWorthy" è false. L'utente li ha già letti e sa cosa fare: non va avvisato di nuovo, mai.
- Se non trovi nulla di specifico sul web, dillo onestamente in "summary" — non inventare date o dettagli.${
    favoriteTeam
      ? `
- L'utente tifa ${favoriteTeam}. Se l'interesse è una partita di calcio: quando il ${favoriteTeam} gioca IN CASA gli interessano i biglietti normali; quando gioca IN TRASFERTA gli interessano SOLO i biglietti del SETTORE OSPITI (la vendita del settore ospiti ha date, prezzi e requisiti propri, spesso la tessera del tifoso) — cerca e riferisci quelli, non la vendita per i tifosi della squadra di casa. Di' sempre esplicitamente di quale settore stai parlando.
- Errore concreto già successo: interesse "juve-inter 18 ottobre" (Inter in trasferta) — un avviso ha detto "la partita è SOLD-OUT secondo Juventus.com", vero e verificabile, ma SBAGLIATO da riferire: quella notizia riguarda i biglietti generali/della squadra di casa, che possono esaurirsi molto prima che la vendita del settore ospiti per i tifosi della Inter sia nemmeno aperta. "La partita è sold-out" NON è mai una risposta valida a un interesse sul settore ospiti — se non trovi una pagina che parli esplicitamente e per nome del settore ospiti (apertura vendita, prezzo, esaurimento DI QUEL settore), "alertWorthy" è false: di' in "summary" che il settore ospiti non risulta ancora aperto, non riferire lo stato della vendita generale come se rispondesse alla domanda.`
      : ""
  }`;

  const lastKnownLine = lastKnownSummary
    ? `L'ultima volta (ieri o prima) sapevi questo: "${lastKnownSummary}".`
    : "Non hai ancora controllato prima d'ora.";
  const sentLine = known.alerts.length
    ? `Avvisi GIÀ mandati all'utente (non ripeterli):\n${known.alerts.map((a) => `- ${a.text}`).join("\n")}`
    : "Nessun avviso mandato finora per questo interesse.";

  const userMessage = `Interesse da controllare: "${item}".\n${lastKnownLine}\n${sentLine}\nCerca sul web e dimmi se c'è qualcosa di nuovo su questo interesse, secondo quello che descrive.`;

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
