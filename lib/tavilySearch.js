// Ricerca web gratuita di riserva con Tavily (piano gratuito senza carta), guardia anti-loop
// con conteggio separato di tentativi e risultati (Mark XI.3) e scudo contro l'invio di
// documenti personali alla ricerca sul web. SOLO per cose PUBBLICHE.
import { pulisciTestoEsterno } from "./scudoTesto.js";

const TAVILY_URL = "https://api.tavily.com/search";

const RE_MARCATORE_DOC = /(?:===\s*(?:DOCUMENTO|ESTRATTO DA)|---\s*(?:Foglio|Pagina|Slide)\b|\[Riga\s+\d+\]\s*[A-Z]+\d+:)/i;
const RE_PERCORSO_PERSONALE = /(?:~\/Jarvis-(?:Documenti|Memoria)|\/Users\/[^\s]+|\b(?:nei miei documenti|dai miei appunti|dal mio file|nel mio pdf|dal mio excel|piano_esami\.xlsx|contratto\s+di\s+affitto)\b)/i;
const RE_FILE_LOCALE = /\b[\w.-]+\.(?:pdf|docx|doc|xlsx|pptx|odt|rtf)\b/i;
const RE_ID_SENSIBILE = /\b(?:IT\d{2}[A-Z]\d{10}[A-Z0-9]{12}|[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z]|(?:\d{4}[\s-]?){3}\d{4})\b/i;

// Estrae la domanda pulita anche se arriva dentro il blocco "Adesso (ora di Roma): ...\n\nDomanda: ..."
export function preparaQueryTavily(domanda) {
  const raw = String(domanda || "").trim();
  if (!raw) return "";
  const m = raw.match(/(?:^|\n)Domanda:\s*([\s\S]+)$/i);
  const pulita = (m ? m[1] : raw).replace(/\s+/g, " ").trim();
  return pulita.slice(0, 360);
}

// Mark XI.3: impedisce di mandare contenuti o riferimenti di documenti personali a motori di ricerca web.
export function contieneDocumentoPersonale(domanda) {
  const raw = String(domanda || "");
  const q = preparaQueryTavily(raw);
  if (!raw.trim()) return false;
  if (RE_MARCATORE_DOC.test(raw)) return true;
  if (RE_ID_SENSIBILE.test(raw)) return true;
  if (RE_PERCORSO_PERSONALE.test(q)) return true;
  if (RE_FILE_LOCALE.test(q)) return true;
  // Un blocco molto lungo incollato con più righe ha l'aspetto di un estratto di documento, non di una ricerca web.
  if (q.length > 320 && /\n/.test(raw.slice(raw.lastIndexOf("Domanda:") + 8))) return true;
  return false;
}

// Guardia anti-loop con contatori separati per tentativi e risultati utili.
// Compatibile sia con creaGuardiaRicerca(1) sia con creaGuardiaRicerca({ maxTentativi: 2, maxRisultati: 1 }).
export function creaGuardiaRicerca(opzioni = 1) {
  const cfg = typeof opzioni === "number"
    ? { maxTentativi: Math.max(1, opzioni), maxRisultati: Math.max(1, opzioni) }
    : {
        maxTentativi: Math.max(1, Number(opzioni?.maxTentativi) || 2),
        maxRisultati: Math.max(1, Number(opzioni?.maxRisultati) || 1),
      };
  let tentativi = 0;
  let risultati = 0;
  const esiti = [];

  return {
    puoCercare() {
      return tentativi < cfg.maxTentativi && risultati < cfg.maxRisultati;
    },
    consuma(provider = "web") {
      if (tentativi >= cfg.maxTentativi || risultati >= cfg.maxRisultati) return false;
      tentativi += 1;
      esiti.push({ provider, esito: "in-corso" });
      return true;
    },
    segnaEsito(provider, esito) {
      const ultimo = esiti[esiti.length - 1];
      if (ultimo && ultimo.provider === provider && ultimo.esito === "in-corso") {
        ultimo.esito = esito;
      } else {
        esiti.push({ provider, esito });
      }
      if (esito === "ok") risultati += 1;
    },
    conteggio() { return tentativi; },
    tentativi() { return tentativi; },
    risultati() { return risultati; },
    esiti() { return [...esiti]; },
    riepilogo() {
      return {
        tentativi,
        risultati,
        maxTentativi: cfg.maxTentativi,
        maxRisultati: cfg.maxRisultati,
        esiti: [...esiti],
      };
    },
    limite: cfg.maxTentativi,
  };
}

// Estrae URL puliti e unici dai risultati Tavily.
export function estraiFontiTavily(results, max = 3) {
  const seen = [];
  for (const r of Array.isArray(results) ? results : []) {
    const u = String(r?.url || "").trim();
    if (!/^https?:\/\//i.test(u) || seen.includes(u)) continue;
    seen.push(u);
    if (seen.length >= max) break;
  }
  return seen;
}

// Trasforma i risultati Tavily in contesto pulito (protetto da prompt injection) e testo diretto di ripiego.
export function formattaRisultatiTavily(data, { maxResults = 4, appendSources = true } = {}) {
  const answer = pulisciTestoEsterno(String(data?.answer || "")).trim();
  const items = (Array.isArray(data?.results) ? data.results : [])
    .slice(0, maxResults)
    .map((r) => ({
      title: pulisciTestoEsterno(String(r?.title || "")).trim().slice(0, 140),
      url: String(r?.url || "").trim(),
      content: pulisciTestoEsterno(String(r?.content || "")).trim().slice(0, 420),
    }))
    .filter((r) => r.title || r.content);

  const urls = estraiFontiTavily(items, 3);
  const contesto = items
    .map((r, i) => `[${i + 1}] ${r.title || "Fonte"} (${r.url})\n${r.content}`)
    .join("\n\n");

  const corpo = answer || items.map((r) => `${r.title ? `${r.title}: ` : ""}${r.content}`).join("\n\n").trim();
  const text = appendSources && urls.length && corpo
    ? `${corpo}\n\nPagine trovate dalla ricerca (controlla tu):\n${urls.map((u) => `- ${u}`).join("\n")}`
    : corpo;

  return { answer, items, urls, contesto, text };
}

export async function searchWithTavily({
  apiKey,
  query,
  fetchImpl = globalThis.fetch,
  maxResults = 4,
  timeoutMs = 8000,
  guardia = null,
  appendSources = true,
} = {}) {
  const key = String(apiKey || "").trim();
  const q = preparaQueryTavily(query);
  if (!key || !q) return { text: "", urls: [], contesto: "", searches: 0, bloccata: false };
  if (contieneDocumentoPersonale(query)) {
    return { text: "", urls: [], contesto: "", searches: 0, bloccata: true, bloccataPrivacy: true };
  }
  if (guardia && !guardia.consuma("tavily")) {
    return { text: "", urls: [], contesto: "", searches: 0, bloccata: true };
  }
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(TAVILY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        query: q,
        search_depth: "basic",
        include_answer: true,
        max_results: Math.min(6, Math.max(1, maxResults)),
      }),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    if (!res?.ok) {
      guardia?.segnaEsito?.("tavily", "errore");
      throw new Error(`Tavily HTTP ${res?.status || "errore"}`);
    }
    const data = await res.json();
    const formatted = formattaRisultatiTavily(data, { maxResults, appendSources });
    guardia?.segnaEsito?.("tavily", formatted.text ? "ok" : "vuota");
    return { ...formatted, searches: 1, bloccata: false };
  } catch (err) {
    guardia?.segnaEsito?.("tavily", "errore");
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Orchestratore puro e verificabile per Mark XI.3:
 * - blocca domande che contengono documenti personali (0 tentativi esterni);
 * - consuma un tentativo PRIMA di ogni chiamata, separando tentativi da risultati utili;
 * - in caso di risposta vuota o errore passa al servizio successivo fino a maxTentativi;
 * - se tutti falliscono restituisce un messaggio chiaro con il numero esatto di tentativi.
 */
export async function eseguiRicercaWebConRiserva({
  query,
  servizi = [],
  maxTentativi = 2,
  maxRisultati = 1,
} = {}) {
  if (contieneDocumentoPersonale(query)) {
    return {
      ok: false,
      bloccataPrivacy: true,
      provider: null,
      text: "",
      urls: [],
      tentativi: 0,
      risultati: 0,
      esiti: [],
      messaggio: "Non invio documenti o file personali alla ricerca sul web.",
    };
  }

  const guardia = creaGuardiaRicerca({ maxTentativi, maxRisultati });
  for (const s of Array.isArray(servizi) ? servizi : []) {
    if (!s || typeof s.cerca !== "function") continue;
    const nome = s.nome || "web";
    if (!guardia.consuma(nome)) break;
    try {
      const r = await s.cerca(query);
      const testo = String(r?.text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      if (testo && testo !== "Il modello non ha restituito una risposta.") {
        guardia.segnaEsito(nome, "ok");
        const rep = guardia.riepilogo();
        return {
          ok: true,
          bloccataPrivacy: false,
          provider: nome,
          text: testo,
          urls: Array.isArray(r?.urls) ? r.urls : [],
          usage: r?.usage || {},
          searches: r?.searches || 1,
          ...rep,
          messaggio: null,
        };
      }
      guardia.segnaEsito(nome, "vuota");
    } catch {
      guardia.segnaEsito(nome, "errore");
    }
  }

  const rep = guardia.riepilogo();
  const dettaglio = rep.tentativi === 0
    ? "nessun servizio di ricerca attivo"
    : rep.tentativi === 1
      ? "1 tentativo non riuscito"
      : `${rep.tentativi} tentativi non riusciti`;
  return {
    ok: false,
    bloccataPrivacy: false,
    provider: null,
    text: "",
    urls: [],
    ...rep,
    messaggio: `Non sono riuscito a cercare sul web (${dettaglio}). Riprova tra poco.`,
  };
}
