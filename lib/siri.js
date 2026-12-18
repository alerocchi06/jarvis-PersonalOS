// "Ehi Siri, Jarvis" (5 dic 2026, brainstorming con Gemini e Groq: prima idea di tutti e tre). Un Comando rapido dell'iPhone (Siri,
// Tasto Azione, AirPods, Apple Watch, menu Condividi) manda la frase dettata a /api/siri; Jarvis capisce se è una domanda o una cosa
// da segnare e risponde con UNA frase breve che Siri pronuncia. Qui le regole pure (nessuna rete, nessun modello), provate in
// tests/siri.test.mjs; la rotta è app/api/siri/route.js.

import { isQuestion } from "./question.js";

const ETICHETTE = {
  task: "nei task",
  persone: "in Persone",
  finanze: "nei soldi",
  nutrizione: "nel cibo",
  salute: "in Salute",
  obiettivi: "negli obiettivi",
  memoria: "in memoria",
  debiti: "nei debiti",
  calendario: "in calendario",
};

// Siri detta senza punto di domanda: "a che ora ho lezione domani" non finisce con "?". Oltre alla regola di sempre (isQuestion),
// gli attacchi tipici di una domanda parlata. NON "ricordami…" né "devo…": quelli sono cose da segnare.
// (dopo una lettera accentata \b non funziona: si guarda che segua uno spazio, un segno o la fine)
const ATTACCHI_DOMANDA = /^(?:(?:a che|in che|di che|da che|per che|che|com'è|com è|dim\s*mi|racconta\s*mi|parla\s*mi|parla\s+di|leggi\s*mi|mostra\s*mi|fammi sapere|c'è|ci sono|ho qualcosa|ho impegni|ho lezione|sono libero|approfondisci|spiega\s*mi|spiega|riassumi|continua|ripeti|perch[eé]|cio[eè]|fai un esempio|consiglia\s*mi|elenca\s*mi|elenca|confronta|altro|e poi|e quindi|e invece)(?=[\s,.?!]|$)|qual|quand|quant)/i;

// In mani libere (dialogo a voce) il default è rispondere come in una conversazione:
// si registra una cattura solo quando l'intenzione di salvare qualcosa è chiara,
// evitando che frasi trascritte male ("parla mi della mia giornata") creino task.
const ATTACCHI_CATTURA = /^(?:ricorda\s*mi|segna(?:\s*mi)?|salva(?:\s*mi)?|aggiungi|metti|crea|prendi nota|annota|elimina|cancella|sposta|rimanda|compra|lista(?:\s+della\s+spesa)?|scrivi\s+(?:una\s+)?(?:mail|email)|manda\s+(?:una\s+)?(?:mail|email)|devo\s+|ho\s+(?:speso|pagato|mangiato|bevuto|dormito|corso|fatto\s+colazione|pranzato|cenato)|mi\s+sono\s+allenat[oa]|speso\s+|pagato\s+|peso\s+\d|appuntamento\b|riunione\b|visita\b|cena\b|pranzo\b|colazione\b|spuntino\b)/i;
const CATTURA_INTERNA = /(?:\b\d+(?:[,.]\d+)?\s*(?:€|euro)\b|\bmi\s+deve\b|\balle\s+\d{1,2}(?::\d{2})?\b)/i;

export function sembraCatturaParlata(testo) {
  const t = String(testo || "").trim().replace(/^(?:ehi |hey |ok |ciao )?jarvis[,\s]+/i, "").trim();
  if (!t) return false;
  if (sembraDomandaParlata(t)) return false;
  return ATTACCHI_CATTURA.test(t) || CATTURA_INTERNA.test(t);
}

export function sembraDomandaParlata(testo) {
  const t = String(testo || "").trim();
  if (!t) return false;
  return isQuestion(t) || chiedeLaSettimana(t) || ATTACCHI_DOMANDA.test(t.replace(/^(ehi |hey )?jarvis[,\s]+/i, ""));
}

// "la mia settimana", "com'è andata la settimana": il resoconto della settimana senza modello (la stessa scheda di Review).
export function chiedeLaSettimana(testo) {
  return /\b(com'?\s?è andata la|come è andata la|la mia|riassunto della|resoconto della|racconta(mi)? la) settimana\b/i.test(String(testo || ""));
}

// Un testo scritto per lo schermo (grassetti, elenchi, link, emoji) detto da Siri suona male: si tolgono i segni e si taglia alla
// fine di una frase entro `max` caratteri, perché una risposta parlata lunga non la ascolta nessuno.
export function perLaVoce(testo, max = 420) {
  const t = String(testo || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>|~]+/g, "")
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/^\s*[-•·]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/\s*\n+\s*/g, ". ")
    .replace(/\.(\s*\.)+/g, ".")
    .replace(/:\s*\./g, ":")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[.\s]+/, "");
  if (t.length <= max) return t;
  const pezzo = t.slice(0, max);
  const fine = Math.max(pezzo.lastIndexOf(". "), pezzo.lastIndexOf("! "), pezzo.lastIndexOf("? "));
  return fine > max * 0.4 ? pezzo.slice(0, fine + 1) : `${pezzo.slice(0, pezzo.lastIndexOf(" ")).trim()}…`;
}

const quando = (iso, tz) => new Date(iso).toLocaleString("it-IT", { timeZone: tz, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

// La conferma a voce di una cattura (result = runCapture di lib/capture.js). Corta: dove è finita e, per un appuntamento, quando —
// "segnato" e basta non dice se ha capito il giorno giusto.
export function confermaParlata(r, tz = "Europe/Rome") {
  if (!r) return "Non sono riuscito a salvarlo, riprova.";
  if (r.azione === "elimina") {
    if (r.trovato) return `Ho tolto «${r.titolo}» dal calendario.`;
    if (r.ambiguo) return "Ho trovato più appuntamenti simili: dimmi meglio quale, con l'orario.";
    return "Non ho trovato nessun appuntamento così.";
  }
  // Una mail non parte mai senza un sì esplicito: da Siri non c'è un tasto Conferma, quindi niente bozza.
  if (r.destinazione === "email") return "Le mail le preparo dall'app o da Telegram, dove puoi controllarle e confermare.";
  const dove = ETICHETTE[r.destinazione] || r.destinazione;
  const titolo = r.titolo ? `: ${r.titolo}` : "";
  if (r.destinazione === "calendario" && r.dataOra) return `Segnato in calendario${titolo}, ${quando(r.dataOra, tz)}.`;
  return `Segnato ${dove}${titolo}.`;
}

// Quello che arriva dalla lettura di uno screenshot (lib/siriScreenshot.js) si controlla qui: al massimo 3 frasi vere, ognuna
// come la detterebbe l'utente. Uno scontrino NON si registra da qui: le spese da foto passano dalla revisione delle righe e dalla
// scelta carta/contanti nell'app (la stessa regola di Telegram).
export function frasiDalloScreenshot(parsed) {
  if (!parsed || typeof parsed !== "object") return { tipo: "niente", frasi: [] };
  if (parsed.tipo === "scontrino") return { tipo: "scontrino", frasi: [] };
  const frasi = (Array.isArray(parsed.frasi) ? parsed.frasi : [])
    .filter((f) => typeof f === "string")
    .map((f) => f.replace(/\s+/g, " ").trim())
    .filter((f) => f.length >= 4 && f.length <= 300)
    .slice(0, 3);
  return { tipo: frasi.length ? "cattura" : "niente", frasi };
}

// Vero quando lo screenshot è accompagnato da una domanda ("spiegami questo esercizio", "cos'è questo errore?")
// o modo="domanda": in quel caso Jarvis risponde invece di salvare eventi/task in agenda.
export function eDomandaSuScreenshot(modo = "", testo = "") {
  const m = String(modo || "").trim().toLowerCase();
  if (m === "cattura") return false;
  if (m === "domanda") return true;
  const t = String(testo || "").trim();
  if (!t) return false;
  if (/^(segna|salva|metti|aggiungi|ricordami)\b/i.test(t)) return false;
  return true;
}
