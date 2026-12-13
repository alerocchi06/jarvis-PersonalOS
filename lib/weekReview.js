import { readDailyLogs, readWeekReviewRaw } from "@/lib/store";
import { getDateKey, getTodayKey, inizioGiorno } from "@/lib/date";

// "La tua settimana": i numeri degli ultimi 7 giorni messi a fianco dei
// 7 precedenti — task chiusi, giorni con almeno un'abitudine fatta,
// calorie medie nei giorni registrati, spese, peso, umore. Pura
// aggregazione di dati già scritti (nessun modello, nessuna scrittura);
// letture leggere (vedi readWeekReviewRaw). Usata dalla scheda in Review
// e dal comando /settimana su Telegram.
function dayDone(log) {
  return Boolean(log?.habits && Object.values(log.habits).some((v) => v === true || (typeof v === "number" && v > 0)));
}

function summarize(logs, completedAt, expenses, from, to) {
  const inRange = (iso) => {
    const k = getDateKey(new Date(iso));
    return k >= from && k <= to;
  };
  const days = logs.filter((l) => l.date >= from && l.date <= to);
  const withMeals = days.filter((l) => (l.meals || []).length > 0);
  const kcal = withMeals.map((l) => l.meals.reduce((s, m) => s + (m.calories || 0), 0));
  const weights = days.map((l) => l.health?.weight).filter((w) => w);
  const moods = days.map((l) => l.health?.mood).filter((m) => m >= 1 && m <= 5);
  // Un valore per ogni giorno della finestra (anche quelli senza riga):
  // la scheda li disegna come sette pallini, fatto/non fatto.
  const byDate = Object.fromEntries(days.map((l) => [l.date, l]));
  const dayKeys = [];
  for (let d = new Date(`${from}T12:00:00Z`); getDateKey(d) <= to; d.setUTCDate(d.getUTCDate() + 1)) dayKeys.push(getDateKey(d));
  return {
    days: dayKeys.map((k) => ({ date: k, done: dayDone(byDate[k]) })),
    moodAvg: moods.length ? Math.round((moods.reduce((a, b) => a + b, 0) / moods.length) * 10) / 10 : null,
    moodDays: moods.length,
    tasksDone: completedAt.filter(inRange).length,
    habitDays: days.filter(dayDone).length,
    kcalAvg: kcal.length ? Math.round(kcal.reduce((a, b) => a + b, 0) / kcal.length) : null,
    kcalDays: kcal.length,
    spent: Math.round(expenses.filter((e) => inRange(e.createdAt)).reduce((s, e) => s + e.amount, 0) * 100) / 100,
    weightFirst: weights[0] ?? null,
    weightLast: weights.length ? weights[weights.length - 1] : null,
  };
}

// Confronto tra due periodi qualsiasi (item 56, 68: anno contro anno, o
// due mesi a scelta) — stessa aggregazione di readWeekReview ma con le
// date scelte da chi chiama invece che "ultimi 7 vs 7 precedenti prima".
// Una sola lettura che copre l'intervallo più ampio (dalla data più
// vecchia a oggi), poi due riassunti calcolati sugli stessi dati.
export async function readPeriodComparison(from1, to1, from2, to2) {
  const earliest = [from1, from2].sort()[0];
  const latest = [to1, to2].sort().reverse()[0];
  const [logs, raw] = await Promise.all([
    readDailyLogs(earliest, latest),
    readWeekReviewRaw(inizioGiorno(earliest)),
  ]);
  return {
    a: summarize(logs, raw.completedAt, raw.expenses, from1, to1),
    b: summarize(logs, raw.completedAt, raw.expenses, from2, to2),
  };
}

export async function readWeekReview() {
  const todayKey = getTodayKey();
  const baseMs = Date.parse(`${todayKey}T12:00:00Z`);
  const d = (n) => new Date(baseMs - n * 86400000).toISOString().slice(0, 10);
  const thisFrom = d(6);
  const prevFrom = d(13);
  const prevTo = d(7);

  const [logs, raw] = await Promise.all([
    readDailyLogs(prevFrom, todayKey),
    readWeekReviewRaw(inizioGiorno(prevFrom)),
  ]);

  return {
    from: thisFrom,
    to: todayKey,
    current: summarize(logs, raw.completedAt, raw.expenses, thisFrom, todayKey),
    previous: summarize(logs, raw.completedAt, raw.expenses, prevFrom, prevTo),
  };
}

// Versione in testo semplice, per Telegram.
export function formatWeekReview({ current: c, previous: p }) {
  // Differenza scritta per esteso ("(+3)", "(−€ 12,50)"): una freccia da
  // sola su una spesa non dice se "giù" è la spesa o il giudizio.
  const delta = (a, b, fmt = (v) => v) => {
    if (a == null || b == null || a === b) return "";
    const v = Math.round((a - b) * 100) / 100;
    return ` (${v > 0 ? "+" : "−"}${fmt(Math.abs(v))})`;
  };
  const euro = (n) => `€ ${n.toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const moodFaces = ["😞", "😕", "😐", "🙂", "😄"];
  const lines = [
    "📅 La tua settimana (vs i 7 giorni prima)",
    `✅ Task chiusi: ${c.tasksDone}${delta(c.tasksDone, p.tasksDone)}`,
    `🔁 Giorni con abitudini: ${c.habitDays}/7${delta(c.habitDays, p.habitDays)}`,
    c.kcalAvg != null ? `🍽 Kcal al giorno: ${c.kcalAvg} (${c.kcalDays} gg)${delta(c.kcalAvg, p.kcalAvg)}` : "🍽 Kcal: nessun pasto registrato",
    `💶 Spesi: ${euro(c.spent)}${delta(c.spent, p.spent, euro)}`,
    c.weightLast != null ? `⚖️ Peso: ${c.weightLast} kg${c.weightFirst != null && c.weightFirst !== c.weightLast ? ` (${c.weightLast > c.weightFirst ? "+" : "−"}${Math.abs(Math.round((c.weightLast - c.weightFirst) * 10) / 10)} in settimana)` : ""}` : "⚖️ Peso: nessuna pesata",
    c.moodAvg != null ? `${moodFaces[Math.min(4, Math.max(0, Math.round(c.moodAvg) - 1))]} Umore medio: ${c.moodAvg}/5 (${c.moodDays} gg)` : "😐 Umore: non segnato",
  ];
  return lines.join("\n");
}
