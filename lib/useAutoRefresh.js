"use client";

import { useEffect, useRef } from "react";
import { clearFetchCache } from "@/lib/fetchCache";
import { dopoLeScritture } from "@/lib/scrittureInFila";

// Un evento in più di quanto serva a un fetch iniziale: quando la cattura
// avviene sulla stessa pagina (barra in basso), le altre schede devono
// aggiornarsi subito, non aspettare il prossimo giro del controllo
// periodico. CaptureBar lo lancia dopo ogni cattura riuscita.
export const CAPTURE_EVENT = "jarvis:capture";

// Con più scritture in fila (doppio tocco, lib/scrittureInFila.js) le schede si rileggono UNA volta, quando l'ultima ha finito:
// rileggere a metà mostrava per un attimo i dati senza l'ultimo tocco.
let rilettura = false;
export function notifyCapture() {
  if (typeof window === "undefined" || rilettura) return;
  rilettura = true;
  dopoLeScritture(() => {
    rilettura = false;
    clearFetchCache();
    window.dispatchEvent(new Event(CAPTURE_EVENT));
  });
}

// notifyCapture() parte solo a scrittura confermata — giusto per le altre
// schede (leggono dati che devono esistere davvero), ma per Jarvis
// stesso vuol dire reagire con centinaia di ms di ritardo su ogni tocco,
// non nell'istante dell'interazione. Questo evento è più leggero apposta
// (solo un guizzo visivo, nessun dato da aggiornare) e parte subito,
// appena l'utente fa qualcosa — prima ancora di sapere se la scrittura
// dietro andrà a buon fine.
export const ACTIVITY_EVENT = "jarvis:activity";

export function notifyActivity() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ACTIVITY_EVENT));
  }
}

// La striscia (Home) è calcolata solo sul server, da un giro di lettura
// dei log giornalieri — anche con notifyCapture(), aggiornarla vuol dire
// aspettare che la scrittura dell'abitudine torni E che un secondo giro
// separato (il fetch del profilo) risponda: due andirivieni di rete,
// diversi secondi su una connessione reale, non solo in locale. Questo
// evento porta il delta esatto (+1 quando "oggi" passa da nessuna
// abitudine fatta ad almeno una, -1 al contrario) — così la Home può
// muovere la striscia subito, ottimisticamente, invece di aspettare il
// giro dal server. Il prossimo aggiornamento vero la corregge comunque,
// se mai servisse. Chi chiama calcola il delta (sa il prima e il dopo
// del proprio tocco); questo evento si limita a portarlo.
export const DAY_DONE_EVENT = "jarvis:day-done-change";

export function notifyDayDoneChange(delta) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DAY_DONE_EVENT, { detail: { delta } }));
  }
}

// Quanti task sono da fare oggi o in ritardo — lo sa CardWelcome, che i
// task li legge comunque ogni 90 secondi; la tabbar li mostra come
// pallino sulla scheda Task. Un evento invece di una seconda lettura:
// zero chiamate in più per un numero che qualcun altro ha già in mano.
export const TASKS_DUE_EVENT = "jarvis:tasks-due";

export function notifyTasksDue(count, origine = "home") {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TASKS_DUE_EVENT, { detail: { count, origine } }));
  }
}

// Il tasto acqua compare in due posti (CardWelcome in Home, il contatore
// in CardAbitudini) che leggono lo stesso valore ciascuno per conto suo —
// un tocco su uno dei due lo aggiorna subito lì, ma l'altro restava
// indietro finché non arrivava notifyCapture() E un giro di fetch intero
// (due andirivieni di rete, qualche secondo su una connessione vera):
// sembrava "sfasato", non solo in ritardo. Questo evento porta il valore
// esatto già calcolato da chi tocca — l'altro lo applica subito,
// ottimisticamente, invece di aspettare una lettura fresca.
export const WATER_CHANGE_EVENT = "jarvis:water-change";

export function notifyWaterChange(value) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(WATER_CHANGE_EVENT, { detail: { value } }));
  }
}

// A freddo (icona da telefono, app terminata) lo scheletro della Home
// resta a vista per diversi secondi con dati chiaramente segnaposto —
// "Striscia di 0 giorni" quando in realtà sono 4, l'ora "- -:- -" — che
// per un istante sembrano dati veri sbagliati, non un caricamento in
// corso. CardWelcome lancia questo evento la prima volta che il profilo
// vero arriva: page.js lo usa per tenere una schermata d'apertura sopra
// a tutto finché non succede, invece di mostrare quel segnaposto.
export const APP_READY_EVENT = "jarvis:app-ready";

export function notifyAppReady() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(APP_READY_EVENT));
  }
}

// Richiama fetchFn al montaggio, poi di nuovo ogni intervalMs (per le
// catture arrivate da fuori, come Telegram — non c'è modo di sapere subito
// che sono successe) e ogni volta che notifyCapture() viene chiamato
// altrove nella pagina (per le catture fatte qui, che non devono aspettare
// il giro del controllo periodico). Si ferma da sola quando il componente
// che la usa viene smontato.
//
// 20s (il valore di prima) significava undici schede diverse che
// interrogano Supabase quasi tremila volte al giorno ciascuna, tutto il
// giorno, per settimane — scoperto dopo che il piano gratuito di Supabase
// ha superato il tetto di banda mensile (egress) per questo motivo, non
// per un dato che cresce. 90s taglia quel traffico di 4-5 volte: una
// cattura fatta qui resta istantanea (notifyCapture sopra), una fatta
// altrove (Telegram, un altro dispositivo) impiega al più 90s invece di 20
// per comparire da sola — una differenza che nell'uso reale non si nota.
//
// Il giro periodico si ferma anche quando la scheda/app va in background
// (schermo spento, altra scheda) — nessuno la sta guardando, continuare a
// interrogare il server ogni intervalMs sprecherebbe solo batteria e dati.
// Appena torna visibile riparte subito con un fetch immediato, cosi il
// comportamento percepito resta identico a prima.
//
// Le 5 schermate (Home/Task/Finanze/Review/Settings) restano tutte montate
// insieme, nascoste via CSS — senza `active` le schede di una schermata
// che non si sta guardando continuerebbero a interrogare il server ogni
// intervalMs, per tutta la sessione. `active` (di default true, per chi
// non fa parte di questo schema di schermate) fa esattamente come la
// visibilità della scheda: ferma il giro quando è false, lo fa ripartire
// con un fetch immediato quando torna true.

// Cosa conta come "l'utente c'è": un tocco, un tasto, una rotellina.
// Il movimento del mouse è escluso apposta — un mouse urtato o un cursore
// fermo sopra la finestra non sono uso dell'app.
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];

export function useAutoRefresh(fetchFn, intervalMs = 90000, active = true) {
  const fetchFnRef = useRef(fetchFn);
  fetchFnRef.current = fetchFn;
  // Quando è stata fatta l'ultima chiamata: tornare attivi (una sezione
  // della Home rivisitata, l'app ripresa dal background dopo un attimo)
  // non fa ripartire una lettura se l'ultima è di pochi secondi fa — i
  // dati sono ancora buoni e la scheda si mostra all'istante, senza il
  // giro di rete. Una cattura (notifyCapture) forza comunque la lettura.
  const lastCallAtRef = useRef(0);
  // L'ultimo segno di vita dell'utente su questa scheda (vedi il ritmo a
  // riposo più sotto). Parte da "adesso": chi apre l'app la sta usando.
  const lastActivityAtRef = useRef(Date.now());

  useEffect(() => {
    if (!active) return;

    // Una scheda lasciata aperta e non toccata (il portatile acceso sulla
    // scrivania tutto il pomeriggio) è visibile ma nessuno la guarda
    // davvero: continuare a interrogare il server ogni 90 secondi per ore
    // è esattamente il traffico che ha fatto sforare il piano gratuito.
    // Dopo 5 minuti senza un tocco, un tasto o una rotellina, i giri si
    // diradano a un quinto (uno ogni 7-8 minuti invece di ogni 90
    // secondi); al primo segno di vita si torna subito al ritmo normale,
    // con una lettura immediata — per chi usa l'app non cambia nulla.
    const IDLE_AFTER_MS = 5 * 60 * 1000;
    const IDLE_FACTOR = 5;

    // Un solo giro fallito (500 transitorio, rete a singhiozzo) non deve
    // mai propagarsi come promise non gestita né fermare i giri
    // successivi — ognuna delle schede che usa questo hook altrimenti
    // dovrebbe ripetere lo stesso try/catch da sé, e capita spesso che non
    // lo faccia (vedi CardSport, rimasta bloccata in caricamento su un
    // solo errore). La scheda tiene i dati vecchi finché il prossimo giro,
    // 20s-30min dopo, non ci riesce.
    function safeCall() {
      lastCallAtRef.current = Date.now();
      Promise.resolve()
        .then(() => fetchFnRef.current())
        .catch(() => {});
    }
    // "Fresco abbastanza": un terzo dell'intervallo, mai oltre 30 secondi.
    const freshMs = Math.min(30000, Math.round(intervalMs / 3));
    function callUnlessFresh() {
      if (Date.now() - lastCallAtRef.current < freshMs) return;
      safeCall();
    }

    // Tutte le schede della stessa schermata montano nello stesso istante,
    // quindi partirebbero tutte con lo stesso identico intervallo — non
    // solo il primo giro insieme (che serve, dati subito), ma OGNI giro
    // per sempre, ogni intervalMs in punto: un piccolo scatto periodico
    // invece di un carico spalmato nel tempo. Un margine casuale (±10%)
    // sull'intervallo di ripetizione basta a separarle, senza toccare la
    // prima chiamata (resta immediata) né il valore che chi chiama ha
    // scelto in pratica.
    const jitteredInterval = Math.round(intervalMs * (0.9 + Math.random() * 0.2));

    let interval = null;

    function tick() {
      const idleFor = Date.now() - lastActivityAtRef.current;
      if (idleFor > IDLE_AFTER_MS) {
        // A riposo: lascia passare il giro, a meno che non sia già
        // trascorso l'intervallo lungo dall'ultima lettura vera.
        if (Date.now() - lastCallAtRef.current < jitteredInterval * IDLE_FACTOR) return;
      }
      safeCall();
    }

    function startInterval() {
      if (interval !== null) return;
      interval = setInterval(tick, jitteredInterval);
    }
    function stopInterval() {
      if (interval === null) return;
      clearInterval(interval);
      interval = null;
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stopInterval();
      } else {
        callUnlessFresh();
        startInterval();
      }
    }

    callUnlessFresh();
    if (!document.hidden) startInterval();

    const onCapture = () => safeCall();
    function onActivity() {
      const wasIdle = Date.now() - lastActivityAtRef.current > IDLE_AFTER_MS;
      lastActivityAtRef.current = Date.now();
      // Tornare in vita dopo una pausa lunga vale come tornare visibili:
      // una lettura subito (se i dati non sono già freschi), poi ritmo normale.
      if (wasIdle && !document.hidden) callUnlessFresh();
    }
    window.addEventListener(CAPTURE_EVENT, onCapture);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, onActivity, { passive: true });
    }

    return () => {
      stopInterval();
      window.removeEventListener(CAPTURE_EVENT, onCapture);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, onActivity);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, active]);
}
