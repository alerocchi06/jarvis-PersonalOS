// Un solo progetto, tre app (nov 2026, fase E punto 42): Jarvis, Profilo2 e Profilo3 escono dallo stesso codice. Cosa cambia fra
// l'una e l'altra sta qui, in un posto solo: il nome, e quali funzioni sono accese. La variabile NEXT_PUBLIC_APP (jarvis,
// profilo2 o profilo3, impostata nel progetto di hosting di ciascuna) sceglie il profilo; se manca, si è Jarvis.
// I dati restano separati: ogni app ha il suo database (variabili NEXT_PUBLIC_SUPABASE_* proprie).
export const FUNZIONI = ["google", "biglietti", "restoo", "universita", "incarichi", "agenti", "f1", "banca", "documenti", "corpoAvanzato", "canale", "automazioni", "mercati", "palestra", "entrate", "libero", "notifiche", "news", "miniTask", "mercatiHome", "titoli", "struttura2"];   // le funzioni che un profilo può avere o no (le altre sono di tutti)

const PROFILI = {
  // Jarvis ha tutto tranne ciò che è nato per un'altra app: le entrate di denaro e la posta Libero (oggi di Profilo3).
  jarvis: { id: "jarvis", nome: "Jarvis", funzioni: FUNZIONI.filter((f) => !["entrate", "libero", "miniTask", "mercatiHome"].includes(f)) },
  profilo2: { id: "profilo2", nome: "Profilo2", funzioni: ["mercati", "palestra"] },       // Profilo2: ha solo ciò che aveva prima dell'unificazione (Oggi, Corpo, Soldi, Task, Review, Impostazioni); le altre si accendono aggiungendole qui
  profilo3: { id: "profilo3", nome: "Profilo3", funzioni: ["google", "biglietti", "restoo", "incarichi", "entrate", "libero", "miniTask", "agenti", "notifiche", "documenti", "automazioni", "news", "corpoAvanzato", "canale", "mercati", "mercatiHome"] },   // Profilo3: Incarichi, biglietti (Gmail o posta Libero), entrate di denaro, il mini task scritto dalla Home; niente Mercati né Palestra
};

export const profiloDi = (id) => PROFILI[String(id || "").toLowerCase()] || PROFILI.jarvis;
export const APP = profiloDi(process.env.NEXT_PUBLIC_APP);
// (6 dic 2026, "preferivo come era prima, quello prima della nuova struttura") sul computer (sopra i 900 px) la nuova struttura (struttura2) è
// spenta: il PC torna com'era prima, con la barra laterale di tutte le sezioni e le schede di sempre. Telefono e tablet restano come sono.
// L'interruttore lo gira app/page.js dopo il primo disegno (così il primo disegno coincide con quello del server); il codice della
// versione Mac resta nel repository (segnalibro git pc-mac-6-dic-2026) per riprenderlo.
let pcVecchio = false;
export function impostaPcVecchio(v) { pcVecchio = Boolean(v); }
// Solo visibilità nell’app. Nessuno stato utente condiviso fra richieste sul server.
let interessiVisibili;
export function impostaInteressiVisibili(scelte) {
  if (typeof window !== "undefined" && APP.id === "jarvis") interessiVisibili = scelte;
}
export const mostraCalcio = () => interessiVisibili?.calcio !== false;
export const haFunzione = (f, profilo = APP) =>
  !(pcVecchio && f === "struttura2") && profilo.funzioni.includes(f) &&
  !(profilo === APP && (f === "universita" || f === "f1") && interessiVisibili?.[f] === false);

// (6 dic 2026) il computer di Jarvis ha pagine sue (components/pc/): vero solo per Jarvis quando la struttura del telefono è spenta,
// cioè sopra i 900 px. Profilo2, Profilo3, telefono e tablet restano come sono.
export const pcJarvis = () => APP.id === "jarvis" && !haFunzione("struttura2");
