"use client";

// Doppio tocco veloce (30 nov 2026). Due spunte date di fila (due voci del piano di studio, due abitudini, ...) facevano partire
// due salvataggi INSIEME: ognuno rileggeva il dato dal server prima che l'altro l'avesse scritto, così l'ultimo cancellava il
// primo; e la rilettura dopo il primo salvataggio faceva sparire per un attimo il secondo dallo schermo. Era lo stesso difetto già
// sistemato per l'acqua (lib/acquaCoda.js); qui la cura vale per tutta l'app:
//
//  1. installaScrittureInFila(): le scritture (POST/PATCH/PUT/DELETE) verso /api/... partono in FILA, una quando la precedente
//     ha risposto (quelle lente, verso un'AI, ognuna nella sua fila). Sul server molte rotte rileggono e riscrivono un'intera colonna (updateState in lib/store.js):
//     due richieste sovrapposte si cancellavano a vicenda.
//  2. inFila(chiave, lavoro): per chi rilegge e poi scrive dal telefono (salvaCampoProfilo, salvaAbitudini, l'Università, ...):
//     il secondo lavoro con la stessa chiave rilegge solo dopo che il primo ha scritto. Tutti quelli che erano in fila ricevono
//     alla fine il risultato dell'ULTIMO lavoro riuscito (il più aggiornato), così lo schermo non torna indietro a metà.
//  3. notifyCapture() (lib/useAutoRefresh.js) aspetta che la fila sia vuota prima di far rileggere le schede: una lettura sola,
//     alla fine, invece di una dopo ogni tocco con i dati ancora a metà.

let inCorso = 0;                 // scritture e lavori di rilettura+scrittura non ancora finiti
const quandoVuota = [];          // da chiamare appena inCorso torna a zero
const ATTESA_MASSIMA = 10000;    // una scrittura bloccata non ferma le altre per sempre

function piu() { inCorso++; }
function meno() {
  inCorso = Math.max(0, inCorso - 1);
  if (inCorso === 0) quandoVuota.splice(0).forEach((f) => { try { f(); } catch {} });
}

export const scrittureInCorso = () => inCorso > 0;

/** Chiama `f` quando non c'è più nessuna scrittura in corso (subito, se non ce n'è). */
export function dopoLeScritture(f) {
  if (inCorso === 0) f();
  else quandoVuota.push(f);
}

// aspetta `p`, ma non più di ATTESA_MASSIMA
function alPiuTardi(p) {
  let timer;
  return Promise.race([p, new Promise((r) => { timer = setTimeout(r, ATTESA_MASSIMA); })]).finally(() => clearTimeout(timer));
}

const file = new Map();   // chiave → { catena, n, ultimo, attesi }

/**
 * Esegue `lavoro` (una funzione async) dopo quelli già in fila con la stessa chiave. Restituisce il risultato dell'ultimo lavoro
 * riuscito della fila, consegnato quando la fila si svuota; se il PROPRIO lavoro fallisce, l'errore arriva subito.
 */
export function inFila(chiave, lavoro) {
  let f = file.get(chiave);
  if (!f) { f = { catena: Promise.resolve(), n: 0, ultimo: undefined, attesi: [] }; file.set(chiave, f); }
  const fila = f;
  fila.n++;
  piu();
  return new Promise((resolve, reject) => {
    const turno = alPiuTardi(fila.catena).then(async () => {
      try {
        fila.ultimo = await lavoro();
        fila.attesi.push(resolve);
      } catch (e) {
        reject(e);
      } finally {
        fila.n--;
        if (fila.n === 0) { const ultimo = fila.ultimo; fila.ultimo = undefined; fila.attesi.splice(0).forEach((r) => r(ultimo)); }
        meno();
      }
    });
    fila.catena = turno;
  });
}

// ---- 1. le scritture ai dati, in fila

const rotte = new Map();   // fila → ultima scrittura partita (la promessa della sua risposta)
const SCRIVE = new Set(["POST", "PATCH", "PUT", "DELETE"]);
// Le scritture ai dati stanno tutte in UNA fila: rotte diverse toccano le stesse cose (/api/tasks/1/complete e /api/tasks/2/complete,
// /api/habits e /api/nutrition sullo stesso giorno). Restano fuori, ognuna nella sua fila, quelle che chiamano un'AI o un servizio
// esterno e possono metterci secondi: una cattura lunga non deve far aspettare la spunta di un task.
const LENTE = /^\/api\/(capture|ask|agents|jarvis(?!\/azione)|voce|voice|voice-live|translate-speech|interroga|impara|documenti|search|mcp|ricerche|offerte|markets|fx|telegram|push|health\/diet-scan|appunti|review|bank|finance\/refresh|backup|orario|lyfta|email|sport|f1|mail-digest|export|news|link|auth|importa-piano(?!\/salva)|tragitto)(\/|$)/;

function rottaDi(input, init) {
  try {
    const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
    const metodo = String(init?.method || req?.method || "GET").toUpperCase();
    if (!SCRIVE.has(metodo)) return null;
    const url = new URL(req ? req.url : String(input), window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return null;
    return LENTE.test(url.pathname) ? url.pathname : "dati";
  } catch {
    return null;
  }
}

// ---- 4. aggiornamento istantaneo (dic 2026, richiesta dell'utente: "ogni modifica deve vedersi subito, senza ricaricare")
// Prima ogni componente doveva ricordarsi di chiamare notifyCapture() dopo il proprio salvataggio, e diversi non lo facevano:
// la scheda toccata cambiava, le altre (Home, Task, Soldi…) restavano vecchie fino al giro dei 90 s. Ora qualsiasi scrittura
// ai dati andata a buon fine fa rileggere tutte le schede, una volta sola a fila vuota (notifyCapture si raggruppa da sé).
// Solo se l'utente ha toccato o scritto qualcosa da poco: una scrittura partita da sola (una scheda che segna "letto" quando
// si apre) non deve far ripartire tutte le letture — sarebbe banda sprecata e, nel caso peggiore, un giro senza fine.
const FINESTRA_TOCCO_MS = 15000;
let ultimoTocco = 0;

/** Da chiamare una volta, all'avvio dell'app (app/page.js). `dopoScrittura`: cosa fare dopo una scrittura riuscita voluta dall'utente. */
export function installaScrittureInFila({ dopoScrittura } = {}) {
  if (typeof window === "undefined" || window.__scrittureInFila) return;
  window.__scrittureInFila = true;
  for (const ev of ["pointerdown", "keydown", "touchstart"]) {
    window.addEventListener(ev, () => { ultimoTocco = Date.now(); }, { capture: true, passive: true });
  }
  const originale = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const rotta = rottaDi(input, init);
    if (!rotta) return originale(input, init);
    piu();
    const voluta = Date.now() - ultimoTocco < FINESTRA_TOCCO_MS;
    const prima = rotte.get(rotta) || Promise.resolve();
    // una scrittura mandata mentre la pagina si chiude (keepalive) parte subito: non può aspettare
    const risposta = init?.keepalive ? originale(input, init) : alPiuTardi(prima).then(() => originale(input, init));
    if (dopoScrittura && voluta && rotta === "dati") {
      risposta.then((r) => { if (r?.ok) { try { dopoScrittura(); } catch {} } }, () => {});
    }
    const finita = risposta.then(() => {}, () => {});
    rotte.set(rotta, finita);
    finita.then(() => { if (rotte.get(rotta) === finita) rotte.delete(rotta); meno(); });
    return risposta;
  };
}
