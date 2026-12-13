import { readDailyLogs } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { giornoMeno, computeStreak, computeBestStreak, computeSettimana } from "./streakLogica.js";

// Giorni consecutivi, contando all'indietro da oggi, con almeno un'abitudine
// completata. Centoventi giorni bastano abbondanti per qualunque striscia
// reale — molto più leggero che rileggere ogni log giornaliero mai scritto.
// { current, best, settimana } — chi vuole solo il numero (i chiamanti di sempre)
// legge `current`; readStreakDetails è la stessa lettura con anche il record.
export async function readStreakDetails() {
  try {
    const todayKey = getTodayKey();
    const lookbackKey = giornoMeno(todayKey, 120);
    const recentLogs = await readDailyLogs(lookbackKey, todayKey, { columns: "date,habits" });
    const dailyLogsByDate = Object.fromEntries(recentLogs.map((l) => [l.date, l]));
    const current = computeStreak(dailyLogsByDate, todayKey);
    return {
      current,
      best: Math.max(current, computeBestStreak(dailyLogsByDate)),
      settimana: computeSettimana(dailyLogsByDate, todayKey),
    };
  } catch (error) {
    // /api/profile e /api/widget leggono la striscia insieme al resto in
    // un solo Promise.all — un intoppo passeggero qui non deve far sparire
    // nome, città e abitudini insieme a un numero che si aggiorna al giro dopo.
    console.error("striscia non calcolata, continuo con 0:", error);
    return { current: 0, best: 0, settimana: 0 };
  }
}

export async function readStreak() {
  return (await readStreakDetails()).current;
}
