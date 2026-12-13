// Calcolo puro della striscia di abitudini (nessuna rete, nessun orologio interno: "oggi" arriva da fuori).
// Usa chiavi data pure "AAAA-MM-GG" a mezzogiorno UTC, così il cambio d'ora legale non salta né raddoppia mai un giorno.
const DAY_MS = 86400000;
const MAX_STREAK_GIORNI = 366;

export function isDayDone(log) {
  return Boolean(
    log?.habits && Object.values(log.habits).some((v) => v === true || (typeof v === "number" && v > 0))
  );
}

export function giornoMeno(dateKey, giorni = 1) {
  const t = Date.parse(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t - giorni * DAY_MS).toISOString().slice(0, 10);
}

export function computeStreak(dailyLogsByDate, oggiKey) {
  if (!oggiKey || !dailyLogsByDate) return 0;
  let key = isDayDone(dailyLogsByDate[oggiKey]) ? oggiKey : giornoMeno(oggiKey, 1);
  let streak = 0;
  while (key && streak < MAX_STREAK_GIORNI && isDayDone(dailyLogsByDate[key])) {
    streak++;
    key = giornoMeno(key, 1);
  }
  return streak;
}

export function computeBestStreak(dailyLogsByDate) {
  if (!dailyLogsByDate) return 0;
  const dates = Object.keys(dailyLogsByDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of dates) {
    if (!isDayDone(dailyLogsByDate[date])) { run = 0; prev = null; continue; }
    const consecutive = prev && Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${prev}T12:00:00Z`)) / DAY_MS) === 1;
    run = consecutive ? run + 1 : 1;
    prev = date;
    if (run > best) best = run;
  }
  return best;
}

export function computeSettimana(dailyLogsByDate, oggiKey) {
  if (!oggiKey || !dailyLogsByDate) return 0;
  let giorni = 0;
  for (let i = 0; i < 7; i++) {
    const key = giornoMeno(oggiKey, i);
    if (key && isDayDone(dailyLogsByDate[key])) giorni++;
  }
  return giorni;
}
