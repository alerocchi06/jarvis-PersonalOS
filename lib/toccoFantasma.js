// Guardia contro il "tocco fantasma" (27 nov 2026).
//
// Il problema: sul telefono un doppio tocco rapido su una voce che cambia pagina fa arrivare il SECONDO tocco sulla pagina
// appena aperta, su quello che ora c'è sotto il dito. Misurato a 390 px: da Altro → News il secondo tocco apriva l'articolo
// di apertura (un sito esterno: "navigazione non voluta"); da Impostazioni → "Profilo e aspetto" cadeva sul campo Nome
// (tastiera aperta, pagina che salta); sulla ✓ di un task completava il task successivo, salito al posto di quello sparito.
//
// La cura: per un attimo (350 ms) dopo uno di questi cambi, i tocchi COL DITO vengono scartati prima che arrivino a React.
// Mouse, penna, tastiera e lettori di schermo (VoiceOver attiva con un clic senza dito, detail 0) non sono mai bloccati,
// e la barra in basso (.app-tabbar) resta sempre usabile: lì il pulsante sotto il dito è sempre lo stesso.
//
// Chi la usa: app/page.js (installa una volta e chiama bloccaTocchi in activateScreen), ScreenSettings (cambio di
// categoria), ScreenCRM (task completato). Solo aspetto del tocco: nessun dato letto o scritto.

let bloccatoFino = 0;
let installata = false;

const DURATA = 350;

/** Scarta i tocchi col dito per `ms` millisecondi da adesso (si chiama subito dopo un cambio di pagina o di contenuto). */
export function bloccaTocchi(ms = DURATA) {
  if (typeof performance === "undefined") return;
  bloccatoFino = Math.max(bloccatoFino, performance.now() + ms);
}

function dentroLaFinestra() {
  return performance.now() < bloccatoFino;
}

function esente(target) {
  return !!target?.closest?.(".app-tabbar");
}

/** Mette in ascolto la guardia sull'intera pagina; chiamarla più volte non fa niente. Restituisce la funzione che la toglie. */
export function installaGuardiaTocchi() {
  if (installata || typeof document === "undefined") return () => {};
  installata = true;

  // touchend: fermarlo impedisce anche il clic e il fuoco "simulati" che il browser genera dopo il dito
  // (quindi niente tastiera che si apre su un campo). passive:false serve per poter chiamare preventDefault.
  const suTouchEnd = (e) => {
    if (!dentroLaFinestra() || esente(e.target)) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  };

  // click: rete di sicurezza per i browser che il clic lo mandano lo stesso. Solo clic nati da un dito.
  const suClick = (e) => {
    if (!dentroLaFinestra() || esente(e.target)) return;
    if (e.detail === 0) return;                                  // tastiera o lettore di schermo: mai bloccati
    if (e.pointerType && e.pointerType !== "touch") return;      // mouse e penna: mai bloccati
    if (!e.pointerType && !("ontouchstart" in window)) return;   // browser vecchi senza pointerType, su un computer
    e.preventDefault();
    e.stopPropagation();
  };

  document.addEventListener("touchend", suTouchEnd, { capture: true, passive: false });
  document.addEventListener("click", suClick, true);
  return () => {
    document.removeEventListener("touchend", suTouchEnd, { capture: true });
    document.removeEventListener("click", suClick, true);
    installata = false;
  };
}
