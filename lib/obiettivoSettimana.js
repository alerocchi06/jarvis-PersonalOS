// L'obiettivo di allenamenti a settimana (nov 2026, dall'idea di Liftoff: obiettivo settimanale e settimane di fila).
// Pura, niente rete. Un "giorno di allenamento" è un giorno con almeno un esercizio registrato; le settimane vanno da
// lunedì a domenica. L'obiettivo vive dentro profile.gymSchedule (già salvato, nessuna migrazione): se c'è la chiave
// "obiettivo" vale quella, altrimenti quanti giorni hai in programma che non siano "riposo".
const GIORNO = 86400000;
const ts = (d) => Date.parse(`${d}T12:00:00Z`);
const chiave = (t) => new Date(t).toISOString().slice(0, 10);

// Il lunedì della settimana che contiene la data.
export function lunedi(data) {
  const t = ts(data);
  const dow = new Date(t).getUTCDay();                       // 0 = domenica
  return chiave(t - ((dow + 6) % 7) * GIORNO);
}

const GIORNI = ["lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato", "domenica"];
export function obiettivoDa(gymSchedule) {
  const gs = gymSchedule || {};
  const esplicito = Number(gs.obiettivo);
  if (Number.isInteger(esplicito) && esplicito >= 1 && esplicito <= 7) return esplicito;
  const programmati = GIORNI.filter((g) => gs[g] && gs[g] !== "riposo").length;
  return programmati > 0 ? programmati : null;
}

// rows: i giorni di /api/health ({ date, workouts: [...] }). Restituisce lo stato della settimana corrente e le ultime 8.
export function statoSettimana(rows, oggi, obiettivo) {
  const allenati = new Set((rows || []).filter((r) => Array.isArray(r.workouts) && r.workouts.length > 0).map((r) => r.date));
  const inizioOggi = lunedi(oggi);
  const conta = (inizio) => { let n = 0; for (let i = 0; i < 7; i++) if (allenati.has(chiave(ts(inizio) + i * GIORNO))) n++; return n; };

  const fatti = conta(inizioOggi);
  const giorniRimasti = 6 - Math.round((ts(oggi) - ts(inizioOggi)) / GIORNO);      // oggi escluso
  const settimane = [];
  for (let k = 7; k >= 0; k--) {
    const inizio = chiave(ts(inizioOggi) - k * 7 * GIORNO);
    const giorni = conta(inizio);
    settimane.push({ inizio, giorni, ok: obiettivo ? giorni >= obiettivo : false, corrente: k === 0 });
  }

  // Settimane di fila: si contano quelle già chiuse che hanno raggiunto l'obiettivo, a ritroso dall'ultima;
  // la settimana in corso si aggiunge solo se l'obiettivo è già raggiunto (non spezza la serie finché non è finita).
  let fila = 0;
  for (let i = settimane.length - 2; i >= 0 && settimane[i].ok; i--) fila++;
  if (settimane[settimane.length - 1].ok) fila++;

  const mancano = obiettivo ? Math.max(0, obiettivo - fatti) : null;
  return { fatti, obiettivo, mancano, giorniRimasti, possibile: mancano == null ? null : mancano <= giorniRimasti + (allenati.has(oggi) ? 0 : 1), raggiunto: obiettivo ? fatti >= obiettivo : false, fila, settimane };
}

export function fraseObiettivo(s) {
  if (!s.obiettivo) return "Imposta quanti giorni a settimana vuoi allenarti.";
  if (s.raggiunto) return s.fatti > s.obiettivo ? `Obiettivo raggiunto, e ne hai fatti ${s.fatti - s.obiettivo} in più.` : "Obiettivo della settimana raggiunto.";
  if (s.mancano === 1) return s.possibile ? "Ne manca uno per l'obiettivo di questa settimana." : "Ne mancava uno: questa settimana non ci arrivi più.";
  return s.possibile ? `Mancano ${s.mancano} allenamenti all'obiettivo di questa settimana.` : `Mancano ${s.mancano} allenamenti: questa settimana non ci arrivi più.`;
}
