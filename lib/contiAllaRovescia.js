// Il conto alla rovescia in Home (dic 2026, idea 36 approvata dall'utente: "i giorni che mancano a un esame, una partita o un
// viaggio"). Niente da segnare a mano: i traguardi si ricavano dai dati che la Home legge già — gli esami dell'Università, i viaggi,
// e gli eventi del calendario che hanno un biglietto allegato (una partita, un concerto, un treno). Pura: oggi arriva da fuori.
// Provata in tests/contiAllaRovescia.test.mjs. Chi la usa: lib/useHomeDati.js → components/HomeRiquadri.js.

const ORIZZONTE_GIORNI = 120;   // più in là di 4 mesi non è un conto alla rovescia, è un'agenda
const MAX = 3;

const giorniFra = (da, a) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / 86400000);
const dataRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** I prossimi traguardi, dal più vicino: [{ titolo, tipo: "esame"|"viaggio"|"evento", data, giorni }]. Oggi conta (giorni 0). */
export function prossimiTraguardi({ esami = [], viaggi = [], eventi = [] } = {}, oggi) {
  const out = [];
  for (const e of esami || []) {
    if (e?.subject && /^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) out.push({ titolo: e.subject, tipo: "esame", data: e.date });
  }
  for (const v of viaggi || []) {
    if (v?.destination && /^\d{4}-\d{2}-\d{2}$/.test(v.dateFrom || "")) out.push({ titolo: v.destination, tipo: "viaggio", data: v.dateFrom });
  }
  for (const e of eventi || []) {
    // solo gli impegni "importanti": con un biglietto allegato. Le lezioni e gli esami dell'Università stanno già sopra.
    if (!e?.start || !e.title || !(e.documentsCount > 0) || e.calendar === "Università") continue;
    out.push({ titolo: e.title, tipo: "evento", data: dataRoma(e.start) });
  }
  const visti = new Set();
  return out
    .map((t) => ({ ...t, giorni: giorniFra(oggi, t.data) }))
    .filter((t) => t.giorni >= 0 && t.giorni <= ORIZZONTE_GIORNI)
    .sort((a, b) => a.giorni - b.giorni || a.titolo.localeCompare(b.titolo))
    .filter((t) => { const k = `${t.tipo}|${t.titolo.toLowerCase()}`; if (visti.has(k)) return false; visti.add(k); return true; })
    .slice(0, MAX);
}

/** "oggi", "domani", "tra 12 g" — corto, per stare su una riga. */
export function quandoBreve(giorni) {
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  return `tra ${giorni} g`;
}
