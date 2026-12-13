// Il punteggio dell'allenamento (nov 2026), sull'idea di app come Liftoff che danno un punteggio a ogni sessione e alla
// settimana — rifatto da zero e senza classifica con gli altri: il confronto è con te stesso. Pura, niente rete.
// Un esercizio vale serie × ripetizioni × (1 + carico / peso corporeo): più peso rispetto al tuo corpo, più vale.
// Senza peso corporeo si usa 70 kg; senza carico (corpo libero) vale solo serie × ripetizioni.
const GIORNO = 86400000;
const ts = (d) => Date.parse(`${d}T12:00:00Z`);
const chiave = (t) => new Date(t).toISOString().slice(0, 10);
const lunedi = (d) => { const t = ts(d); return chiave(t - ((new Date(t).getUTCDay() + 6) % 7) * GIORNO); };

export function punteggioVoce(w, pesoCorporeo) {
  const s = Number(w?.sets), r = Number(w?.reps);
  if (!(s > 0) || !(r > 0)) return 0;
  const bw = Number(pesoCorporeo) > 0 ? Number(pesoCorporeo) : 70;
  const carico = Number(w?.weight) > 0 ? Number(w.weight) : 0;
  return s * r * (1 + carico / bw);
}

// I livelli di esperienza (XP): ogni punto guadagnato in palestra è un XP. Il livello n si raggiunge a 60·n·(n-1)/2
// XP in totale: i primi livelli arrivano in fretta, poi si allungano.
export function livelloXp(xp) {
  const raw = Number(xp);
  const x = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 1e9) : 0;
  let n = 1;
  while (n < 10000 && (60 * (n + 1) * n) / 2 <= x) n++;
  const da = (60 * n * (n - 1)) / 2, a = (60 * (n + 1) * n) / 2;
  return { livello: n, xp: Math.round(x), daXp: da, aXp: a, perc: Math.min(100, Math.round(((x - da) / (a - da)) * 100)) };
}

// Volume sollevato: serie × ripetizioni × carico, in kg (il corpo libero non conta).
export function volumeVoce(w) {
  const s = Number(w?.sets), r = Number(w?.reps), c = Number(w?.weight);
  return s > 0 && r > 0 && c > 0 ? s * r * c : 0;
}

// rows: i giorni di /api/health ({ date, weight, workouts }). Restituisce il punteggio di oggi e della settimana
// (lunedì-domenica), il confronto con la tua media delle 4 settimane prima e il tuo record di settimana.
export function analisiPunteggio(rows, oggi) {
  const giorni = (rows || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const bw = [...giorni].reverse().find((g) => Number(g.weight) > 0)?.weight ?? null;
  const perGiorno = new Map();
  for (const g of giorni) {
    const w = g.workouts || [];
    if (!w.length) continue;
    perGiorno.set(g.date, { punti: w.reduce((s, x) => s + punteggioVoce(x, bw), 0), volume: w.reduce((s, x) => s + volumeVoce(x), 0), esercizi: w.length });
  }
  const perSettimana = new Map();
  for (const [d, v] of perGiorno) { const l = lunedi(d); perSettimana.set(l, (perSettimana.get(l) || 0) + v.punti); }

  const lunOggi = lunedi(oggi);
  const questa = perSettimana.get(lunOggi) || 0;
  const precedenti = [1, 2, 3, 4].map((k) => perSettimana.get(chiave(ts(lunOggi) - k * 7 * GIORNO)) || 0);
  const attive = precedenti.filter((p) => p > 0);
  const media = attive.length ? attive.reduce((s, p) => s + p, 0) / attive.length : null;
  const migliore = [...perSettimana.entries()].reduce((m, [l, p]) => (p > m.punti ? { inizio: l, punti: p } : m), { inizio: null, punti: 0 });
  const arr = (n) => Math.round(n);
  const xpTotale = [...perGiorno.values()].reduce((s, v) => s + v.punti, 0);
  const oggiV = perGiorno.get(oggi) || null;
  return {
    oggi: oggiV ? { punti: arr(oggiV.punti), volume: Math.round(oggiV.volume), esercizi: oggiV.esercizi } : null,
    settimana: arr(questa),
    media: media == null ? null : arr(media),
    variazione: media ? Math.round(((questa - media) / media) * 100) : null,
    xp: livelloXp(xpTotale),
    record: migliore.punti > 0 ? { inizio: migliore.inizio, punti: arr(migliore.punti), questa: migliore.inizio === lunOggi && questa > 0 } : null,
  };
}

export function fraseConfronto(a) {
  if (!a.settimana) return "Questa settimana non hai ancora punteggio.";
  if (a.variazione == null) return "È la tua prima settimana con un punteggio: da qui si confronta.";
  if (a.variazione === 0) return "Come la tua media delle ultime settimane.";
  return a.variazione > 0 ? `${a.variazione}% sopra la tua media delle ultime settimane.` : `${Math.abs(a.variazione)}% sotto la tua media delle ultime settimane.`;
}
