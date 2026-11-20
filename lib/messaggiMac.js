// Messaggi del telefono visti dal Mac — SOLO i numeri, mai il testo.
// Il programma sul Mac (mac-companion/jarvis-mac.mjs) legge dal database dei Messaggi (chat.db) solo tre colonne
// (quando, chi ha scritto, con quale numero) e ne ricava, per ogni contatto: l'ultimo scambio, quanti messaggi
// negli ultimi giorni e in quanto tempo gli rispondi di solito. Il testo dei messaggi non viene mai selezionato,
// quindi non può nemmeno partire. Questa parte è pura (nessuna rete, nessun file): sta qui per essere provata.

export const GIORNI_FINESTRA = 30;
const SECONDI_APPLE = 978307200; // i Messaggi contano dal 1 gennaio 2001
const RISPOSTA_MAX_MIN = 12 * 60; // oltre mezza giornata non è una risposta, è un'altra conversazione
const MAX_CONTATTI = 300;

// L'unica richiesta fatta al database dei Messaggi: NIENTE colonna del testo.
export function sqlMessaggi(giorni = GIORNI_FINESTRA) {
  const g = Math.max(1, Math.min(90, Math.floor(Number(giorni)) || GIORNI_FINESTRA));
  return (
    "SELECT m.date AS data, m.is_from_me AS io, h.id AS numero " +
    "FROM message m JOIN handle h ON m.handle_id = h.ROWID " +
    `WHERE m.date > ((strftime('%s','now') - ${SECONDI_APPLE} - ${g * 86400}) * 1000000000) ` +
    "ORDER BY m.date ASC;"
  );
}

// "+39 333 123 4567", "333-1234567", "0039333..." → "+393331234567". Un indirizzo email o un numero troppo corto → null.
export function normalizzaNumero(valore) {
  if (typeof valore !== "string") return null;
  const v = valore.trim();
  if (!v || v.includes("@")) return null;
  let cifre = v.replace(/[^\d+]/g, "");
  if (cifre.startsWith("00")) cifre = `+${cifre.slice(2)}`;
  if (!cifre.startsWith("+")) {
    cifre = cifre.replace(/\D/g, "");
    // un cellulare italiano senza prefisso (3xx xxxxxxx)
    cifre = /^3\d{8,9}$/.test(cifre) ? `+39${cifre}` : cifre.length >= 8 ? `+${cifre}` : "";
  }
  const solo = cifre.replace(/\D/g, "");
  return solo.length >= 8 && solo.length <= 15 ? `+${solo}` : null;
}

// Dal tempo dei Messaggi (nanosecondi dal 2001, o secondi nelle versioni vecchie) a millisecondi Unix.
export function dataMsDaApple(valore) {
  const n = Number(valore);
  if (!Number.isFinite(n) || n <= 0) return null;
  const secondi = n > 1e12 ? n / 1e9 : n;
  return Math.round((secondi + SECONDI_APPLE) * 1000);
}

// righe: [{ data, io, numero }]. Restituisce una riga per contatto, i più recenti prima.
export function statsPerContatto(righe, adesso = Date.now(), giorni = GIORNI_FINESTRA) {
  const da = adesso - giorni * 86400000;
  const per = new Map();
  for (const r of Array.isArray(righe) ? righe : []) {
    const numero = normalizzaNumero(r?.numero);
    const ms = dataMsDaApple(r?.data);
    if (!numero || ms == null || ms < da || ms > adesso + 3600000) continue;
    if (!per.has(numero)) per.set(numero, []);
    per.get(numero).push({ ms, io: Number(r.io) === 1 });
  }
  const out = [];
  for (const [numero, msgs] of per) {
    msgs.sort((a, b) => a.ms - b.ms);
    let attesaDal = null;
    const attese = [];
    for (const m of msgs) {
      if (!m.io) {
        if (attesaDal == null) attesaDal = m.ms; // il primo messaggio senza risposta
      } else if (attesaDal != null) {
        const min = (m.ms - attesaDal) / 60000;
        if (min <= RISPOSTA_MAX_MIN) attese.push(min);
        attesaDal = null;
      }
    }
    const ultimo = msgs[msgs.length - 1];
    out.push({
      numero,
      ultimoAt: new Date(ultimo.ms).toISOString(),
      ultimoDaMe: ultimo.io,
      scambi: msgs.length,
      rispostaMediaMin: attese.length ? Math.max(1, Math.round(attese.reduce((s, x) => s + x, 0) / attese.length)) : null,
    });
  }
  return out.sort((a, b) => b.ultimoAt.localeCompare(a.ultimoAt)).slice(0, MAX_CONTATTI);
}

// Ricontrollo lato server: arriva solo ciò che ha la forma giusta, tutto il resto è scartato.
export function validaStats(corpo) {
  const lista = Array.isArray(corpo?.contatti) ? corpo.contatti.slice(0, MAX_CONTATTI) : [];
  const out = [];
  for (const c of lista) {
    const numero = normalizzaNumero(c?.numero);
    const ms = Date.parse(c?.ultimoAt);
    if (!numero || !Number.isFinite(ms)) continue;
    const scambi = Math.max(0, Math.min(100000, Math.floor(Number(c.scambi)) || 0));
    const r = Number(c.rispostaMediaMin);
    out.push({
      numero,
      ultimoAt: new Date(ms).toISOString(),
      ultimoDaMe: c.ultimoDaMe === true,
      scambi,
      rispostaMediaMin: Number.isFinite(r) && r > 0 && r <= RISPOSTA_MAX_MIN ? Math.round(r) : null,
    });
  }
  return out;
}

// "ultimo messaggio ieri · rispondi in ~4 min" — per la scheda di una persona.
export function fraseContatto(stat, adesso = Date.now()) {
  if (!stat?.ultimoAt) return "";
  const giorni = Math.floor((adesso - Date.parse(stat.ultimoAt)) / 86400000);
  const quando = giorni <= 0 ? "oggi" : giorni === 1 ? "ieri" : `${giorni} giorni fa`;
  const chi = stat.ultimoDaMe ? "scritto da te" : "scritto da lei/lui";
  const min = stat.rispostaMediaMin;
  const tempo = min == null ? "" : min < 60 ? `rispondi in ~${min} min` : `rispondi in ~${Math.round(min / 60)} h`;
  return [`ultimo messaggio ${quando} (${chi})`, tempo].filter(Boolean).join(" · ");
}
