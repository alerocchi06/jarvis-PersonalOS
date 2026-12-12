// I dati dell'Apple Watch che arrivano dalla Scorciatoia di Salute (o da Health Auto Export) in /api/health/import:
// battito a riposo, HRV e gli allenamenti fatti col Watch. Qui si ripulisce quello che arriva: una Scorciatoia manda
// spesso numeri come testo, giorni vuoti, tipi di allenamento in inglese o valori impazziti. Pura: niente rete.
//
// Gli allenamenti del Watch stanno in health.watchWorkouts, SEPARATI da health.workouts (il registro della palestra: esercizio,
// serie, ripetizioni) — mescolarli avrebbe fatto sovrascrivere l'uno all'altro.

export const LIMITI = {
  restingHeartRate: { min: 25, max: 220 },   // battiti al minuto
  hrv: { min: 1, max: 400 },                 // millisecondi
};

const TIPI = {
  running: "Corsa", run: "Corsa", walking: "Camminata", walk: "Camminata", cycling: "Bici", bike: "Bici", swimming: "Nuoto",
  hiit: "Allenamento intenso", "high intensity interval training": "Allenamento intenso", yoga: "Yoga", hiking: "Escursione",
  "traditional strength training": "Pesi", "functional strength training": "Pesi", "strength training": "Pesi", strength: "Pesi",
  rowing: "Canottaggio", elliptical: "Ellittica", "stair climbing": "Scale", dance: "Danza", soccer: "Calcio", football: "Calcio",
  tennis: "Tennis", basketball: "Basket", core: "Core", "core training": "Core", pilates: "Pilates", boxing: "Boxe", other: "Altro",
};

const num = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(typeof v === "string" ? v.replace(",", ".") : v);
  return Number.isFinite(n) ? n : null;
};

// Un numero della Scorciatoia → un numero nei limiti, oppure null (e il motivo, per dirlo a chi ha mandato).
export function numeroNeiLimiti(campo, valore) {
  const n = num(valore);
  const lim = LIMITI[campo];
  if (n == null) return { valore: null, motivo: "non è un numero valido" };
  if (lim && (n < lim.min || n > lim.max)) return { valore: null, motivo: `fuori dai limiti (${lim.min}–${lim.max})` };
  return { valore: Math.round(n * 10) / 10, motivo: null };
}

// raw: l'array mandato dalla Scorciatoia, [{ type, minutes, kcal?, start? }]. Ritorna { lista, scartati }.
// Al massimo 12 allenamenti per giorno; la lista RIMPIAZZA quella del giorno (la Scorciatoia manda tutti quelli di oggi,
// rimandarli non deve duplicarli).
export function sanificaWatchWorkouts(raw) {
  if (!Array.isArray(raw)) return { lista: null, scartati: raw == null ? 0 : 1 };
  const lista = [];
  let scartati = 0;
  for (const w of raw.slice(0, 12)) {
    if (!w || typeof w !== "object") { scartati++; continue; }
    const minuti = num(w.minutes ?? w.duration);
    const tipoGrezzo = String(w.type ?? w.name ?? "").trim().toLowerCase();
    if (minuti == null || minuti < 1 || minuti > 600 || !tipoGrezzo) { scartati++; continue; }
    const kcal = num(w.kcal ?? w.calories ?? w.activeEnergy);
    const inizio = typeof w.start === "string" && !Number.isNaN(Date.parse(w.start)) ? new Date(w.start).toISOString() : null;
    lista.push({
      tipo: TIPI[tipoGrezzo] || (tipoGrezzo.charAt(0).toUpperCase() + tipoGrezzo.slice(1, 40)),
      minuti: Math.round(minuti),
      ...(kcal != null && kcal >= 0 && kcal <= 5000 ? { kcal: Math.round(kcal) } : {}),
      ...(inizio ? { inizio } : {}),
    });
  }
  scartati += Math.max(0, raw.length - 12);
  return { lista, scartati };
}

// "workouts" è il registro della palestra (a mano e da Lyfta): quello che arriva da fuori si AGGIUNGE, non lo sostituisce
// mai (un campo vuoto della Scorciatoia lo cancellava). Restituisce la lista nuova, o null se non c'è niente da salvare.
export function unisciPalestra(esistenti, arrivati) {
  if (!Array.isArray(arrivati)) return null;
  const lista = Array.isArray(esistenti) ? esistenti : [];
  const chiave = (w) => JSON.stringify([String(w.exercise).trim().toLowerCase(), Number(w.sets), Number(w.reps), w.at || null]);
  const viste = new Set(lista.filter((w) => w?.exercise).map(chiave));
  const nuove = arrivati.filter((w) => w && typeof w === "object" && typeof w.exercise === "string" && w.exercise.trim() && !viste.has(chiave(w))).slice(0, 60);
  return nuove.length ? [...lista, ...nuove] : null;
}
