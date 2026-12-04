import { readDailyLogs, readProfile } from "@/lib/store";
import { getTodayKey, getDateKey } from "@/lib/date";
import { isHabitDone } from "@/lib/habits";

const WINDOW_DAYS = 14;

// Gli ultimi 14 giorni per abitudine, oggi compreso — abbastanza per
// vedere un andamento vero senza appesantire la scheda con mesi di
// storia che nessuno guarda a colpo d'occhio.
export async function readHabitHistory() {

  // "Oggi" viene da getTodayKey(), mai da new Date() letto sul server —
  // stessa regola del resto del progetto (lib/date.js). Le date successive
  // si costruiscono ancorate a mezzogiorno UTC su quella chiave: pura
  // aritmetica di giorni interi, mai un'ora che possa scivolare sul
  // giorno sbagliato quando riformattata nel fuso dell'utente.
  const todayKey = getTodayKey();
  const [y, m, d] = todayKey.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d, 12));
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => {
    const day = new Date(anchor);
    day.setUTCDate(day.getUTCDate() - (WINDOW_DAYS - 1) + i);
    return getDateKey(day);
  });

  // profilo e log insieme, non uno dopo l'altro: due viaggi al database in parallelo (dic 2026, da 310 a ~160 ms)
  const [profile, logs] = await Promise.all([readProfile({ light: true }), readDailyLogs(days[0], todayKey, { columns: "date,habits" })]);
  const habits = profile.habits || [];
  const logsByDate = Object.fromEntries(logs.map((l) => [l.date, l]));

  const byHabit = {};
  for (const habit of habits) {
    const done = days.map((date) => isHabitDone(habit, logsByDate[date]?.habits?.[habit.id]));
    const rate = Math.round((done.filter(Boolean).length / WINDOW_DAYS) * 100);
    byHabit[habit.id] = { done, rate };
  }

  return { days, habits: byHabit };
}
