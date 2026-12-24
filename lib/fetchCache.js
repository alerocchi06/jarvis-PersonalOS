"use client";

import { LETTURE_INSIEME as LETTURE_ELENCO } from "@/lib/lettureInsieme";

// Più schede della Home leggono la stessa risorsa nello stesso istante —
// /api/profile arriva letto da cinque componenti diversi (saluto,
// calendario, abitudini, salute, topbar), /api/habits e /api/tasks da due
// ognuno. Senza questo, aprire la Home genera richieste HTTP e invocazioni
// serverless duplicate per lo stesso identico dato, che si fanno
// concorrenza per la stessa banda proprio nei secondi più critici del
// caricamento (specie su rete mobile). Le chiamate identiche in volo nello
// stesso istante condividono la stessa risposta; una risposta arrivata da
// meno di `ttlMs` viene riusata invece di essere richiesta di nuovo.
//
// Solo per letture (GET): non sostituisce mai una POST/PATCH/DELETE, quelle
// restano scritture dirette con fetch() normale.
const inFlight = new Map();

// Il server risponde quasi in fila: dieci letture insieme arrivano tutte
// dopo ~1,1 s (misurato sul sito pubblicato), mentre con tre alla volta le
// prime arrivano in ~0,2 s e il totale è lo stesso. Quindi al massimo tre
// letture contemporanee, nell'ordine in cui le schede le chiedono — le
// prime a comparire sono quelle di cui la Home ha bisogno subito. Le
// risorse lente perché aspettano un sito esterno (sport, F1, mercati)
// restano fuori dal limite per non bloccare gli altri posti.
const MAX_PARALLEL = 3;
const UNLIMITED_URLS = new Set(["/api/sport", "/api/f1", "/api/markets"]);
let running = 0;
const waiting = [];

function limitedFetch(url, init) {
  if (UNLIMITED_URLS.has(url)) return fetch(url, init);
  return new Promise((resolve, reject) => {
    function start() {
      running += 1;
      // tetto di 20 s: una lettura bloccata non deve tenere occupato un posto
      const guarded = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? { ...init, signal: AbortSignal.timeout(20000) } : init;
      fetch(url, guarded)
        .then(resolve, reject)
        .finally(() => {
          running -= 1;
          const next = waiting.shift();
          if (next) next();
        });
    }
    if (running < MAX_PARALLEL) start();
    else waiting.push(start);
  });
}
const cache = new Map();

// Le letture veloci della Home (solo il nostro database) chieste nello stesso istante partono in UNA richiesta a /api/insieme
// (Fase 3, intervento 1): prima erano otto richieste, tre alla volta, e l'ultima arrivava dopo ~1 s. L'elenco sta in
// lib/lettureInsieme.js, uguale per telefono e server. Se il pacchetto non va (rete, server vecchio), ognuna riparte da sola.
const LETTURE_INSIEME = new Set(LETTURE_ELENCO);
let lotto = null;   // le letture in attesa del prossimo pacchetto: url → [{ resolve, reject }]

// UNA lettura, da sola: la risposta JSON, oppure un rifiuto (errore del server, corpo non JSON)
function leggiSingola(url) {
  return limitedFetch(url, { cache: "no-store" }).then(async (r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const text = await r.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${url}: risposta non JSON`);
    }
  });
}

function spedisciLotto() {
  const l = lotto;
  lotto = null;
  const urls = [...l.keys()];
  const fine = (url, fn) => l.get(url).forEach(fn);
  const daSola = (u) => leggiSingola(u).then((d) => fine(u, (a) => a.resolve(d)), (e) => fine(u, (a) => a.reject(e)));
  if (urls.length === 1) { daSola(urls[0]); return; }   // una sola: il pacchetto non serve
  limitedFetch(`/api/insieme?${urls.map((u) => `u=${encodeURIComponent(u)}`).join("&")}`, { cache: "no-store" })
    .then(async (r) => {
      if (!r.ok) throw new Error(`/api/insieme: ${r.status}`);
      return r.json();
    })
    .then(({ risultati }) => {
      for (const u of urls) {
        const x = risultati?.[u];
        if (x?.ok) fine(u, (a) => a.resolve(x.data));
        else fine(u, (a) => a.reject(new Error(`${u}: ${x?.status || "mancante"}`)));
      }
    })
    .catch(() => urls.forEach(daSola));
}

// la lettura di una risorsa: nel pacchetto se è una delle letture della Home, altrimenti da sola. Le richieste fatte nello stesso
// giro (gli effetti di tutte le schede che si aprono insieme) finiscono nello stesso pacchetto.
function leggiJson(url) {
  if (!LETTURE_INSIEME.has(url)) return leggiSingola(url);
  return new Promise((resolve, reject) => {
    if (!lotto) { lotto = new Map(); setTimeout(spedisciLotto, 0); }
    if (!lotto.has(url)) lotto.set(url, []);
    lotto.get(url).push({ resolve, reject });
  });
}

// Ogni scheda ignora da sola un fallimento suo (per scelta: un intoppo
// isolato non deve rompere tutte le altre) — ma un problema vero (API
// giù, un deploy rotto) fa fallire MOLTE letture diverse quasi insieme,
// non una sola. Questo evento porta chi fallisce/chi torna a funzionare;
// components/NetworkErrorBanner.js conta le finestre di fallimenti
// distinti ravvicinati e mostra un avviso solo per quel pattern, non per
// il singolo intoppo che la pagina già assorbe da sola in silenzio.
export const FETCH_OUTCOME_EVENT = "jarvis:fetch-outcome";

function notifyFetchOutcome(ok, url) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(FETCH_OUTCOME_EVENT, { detail: { ok, url } }));
}

// Dopo una scrittura (notifyCapture) tutto quello che era in cache è
// potenzialmente vecchio: si svuota, così il giro di letture che parte
// subito dopo legge dati freschi invece di una risposta di due secondi
// prima senza il pasto/la spesa appena registrati.
export function clearFetchCache() {
  cache.clear();
  clearPersisted();
}

// ---- Copia sul dispositivo (stale-while-revalidate) ----
// Alla prima lettura di una pagina, per le risorse della lista qui sotto,
// si restituisce subito l'ultima risposta salvata (le schede si riempiono
// nello stesso istante dell'apertura) e intanto parte la lettura vera; se
// il risultato è diverso, un solo evento "capture" fa ricaricare le schede
// con i dati freschi. Si salva solo ciò che è arrivato davvero dal server
// (mai errori), dura al massimo 12 ore e si cancella all'uscita (Esci).
const PERSIST_PREFIX = "jarvis:swr:";
const PERSIST_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const PERSIST_URLS = new Set([
  "/api/profile?light=1", "/api/habits", "/api/tasks", "/api/calendar", "/api/streak",
  "/api/today-summary", "/api/nutrition", "/api/health", "/api/finance", "/api/sport",
  "/api/f1", "/api/debts", "/api/people", "/api/goals", "/api/expenses", "/api/markets",
]);
const staleServed = new Map();
const seenThisLoad = new Set();
let refreshTimer = null;

function readPersisted(url) {
  if (typeof window === "undefined" || !PERSIST_URLS.has(url)) return null;
  try {
    const raw = localStorage.getItem(PERSIST_PREFIX + url);
    if (!raw) return null;
    const { at, data } = JSON.parse(raw);
    return Date.now() - at < PERSIST_MAX_AGE_MS ? data : null;
  } catch {
    return null;
  }
}

function writePersisted(url, data) {
  if (typeof window === "undefined" || !PERSIST_URLS.has(url)) return;
  try {
    localStorage.setItem(PERSIST_PREFIX + url, JSON.stringify({ at: Date.now(), data }));
  } catch {}
}

export function clearPersisted() {
  if (typeof window === "undefined") return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PERSIST_PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
}

// Pulizia completa all'uscita o al cambio profilo (A04): rimuove tutte le chiavi jarvis:*
// da localStorage e svuota sessionStorage, così non restano residui del profilo precedente.
export function pulisciMemoriaUscita(ls, ss) {
  try {
    if (ls) {
      for (let i = ls.length - 1; i >= 0; i--) {
        const key = ls.key(i);
        if (key && key.startsWith("jarvis:")) ls.removeItem(key);
      }
    }
  } catch {}
  try {
    ss?.clear?.();
  } catch {}
}

export function clearLogoutCache() {
  cache.clear();
  staleServed.clear();
  seenThisLoad.clear();
  if (typeof window === "undefined") return;
  pulisciMemoriaUscita(window.localStorage, window.sessionStorage);
}

function scheduleRefreshEvent() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    window.dispatchEvent(new Event("jarvis:capture"));
  }, 150);
}

export function cachedFetch(url, { ttlMs = 3000 } = {}) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < ttlMs) {
    return Promise.resolve(cached.data);
  }

  const pending = inFlight.get(url);
  if (pending) return staleServed.has(url) ? Promise.resolve(staleServed.get(url)) : pending;

  const stale = seenThisLoad.has(url) ? null : readPersisted(url);
  seenThisLoad.add(url);

  // Una risposta di errore (500 di un intoppo del database, 401 a sessione
  // scaduta) NON è un dato: prima veniva letta come JSON e consegnata al
  // chiamante come se lo fosse — `.then(setTasks)` metteva {error: ...}
  // al posto dell'elenco, il primo .filter() esplodeva e la pagina finiva
  // in "Qualcosa è andato storto" per un errore passeggero. Ora è un
  // rifiuto: chi chiama lo ignora (catch) e tiene i dati che aveva, il
  // prossimo giro riprova. Idem per un corpo vuoto o non JSON.
  const promise = leggiJson(url)
    .then((data) => {
      cache.set(url, { data, at: Date.now() });
      writePersisted(url, data);
      if (stale !== null) {
        staleServed.delete(url);
        if (JSON.stringify(stale) !== JSON.stringify(data)) scheduleRefreshEvent();
      }
      notifyFetchOutcome(true, url);
      return data;
    })
    .catch((error) => {
      staleServed.delete(url);
      notifyFetchOutcome(false, url);
      throw error;
    })
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, promise);
  if (stale !== null) {
    staleServed.set(url, stale);
    promise.catch(() => {});
    return Promise.resolve(stale);
  }
  return promise;
}
