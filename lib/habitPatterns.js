// Il "coach" delle abitudini: in quali giorni della settimana le salti e quali
// tieni meglio. Pura. `logs`: { "AAAA-MM-GG": { habits: { id: valore } } } (come i
// log giornalieri); `habits`: [{ id, name, type, goal }]. Un giorno senza log non
// conta (non si sa se l'hai saltata o non hai aperto l'app).
import { isHabitDone } from "./habits.js";

export const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

function weekdayOf(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function habitWeekdayPatterns(habits, logs, { minDays = 3 } = {}) {
  const dates = Object.keys(logs || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
  return habits.map((h) => {
    const byDay = Array.from({ length: 7 }, () => ({ fatte: 0, giorni: 0 }));
    for (const date of dates) {
      const log = logs[date];
      if (!log || typeof log !== "object") continue;
      const wd = weekdayOf(date);
      byDay[wd].giorni += 1;
      if (isHabitDone(h, log.habits?.[h.id])) byDay[wd].fatte += 1;
    }
    const days = byDay.map((d, i) => ({ giorno: WEEKDAYS[i], fatte: d.fatte, giorni: d.giorni, percentuale: d.giorni ? Math.round((d.fatte / d.giorni) * 100) : null }));
    const total = byDay.reduce((s, d) => s + d.giorni, 0);
    const done = byDay.reduce((s, d) => s + d.fatte, 0);
    const valid = days.filter((d) => d.giorni >= minDays);
    const sorted = [...valid].sort((a, b) => a.percentuale - b.percentuale);
    return {
      abitudine: h.name || h.id,
      giorni_osservati: total,
      percentuale_totale: total ? Math.round((done / total) * 100) : null,
      giorno_peggiore: sorted.length ? sorted[0].giorno : null,
      giorno_migliore: sorted.length ? sorted[sorted.length - 1].giorno : null,
      per_giorno: days,
    };
  });
}
