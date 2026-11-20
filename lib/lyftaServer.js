// La parte di Lyfta che tocca il database (la parte pura sta in lib/lyfta.js, provata con i test).
import { updateDailyLog, readProfile } from "@/lib/store";
import { isNumericHabit, isHabitDone } from "@/lib/habits";
import { sincronizzaLyfta } from "@/lib/lyfta";

// Come a mano (app/api/health/workout): un allenamento segnato marca da solo l'abitudine "palestra", se esiste.
async function segnaPalestra(date) {
  const profile = await readProfile({ light: true });
  const gymHabit = (profile.habits || []).find((h) => h.id.toLowerCase().includes("palestra") || (h.name || "").toLowerCase().includes("palestra"));
  if (!gymHabit) return;
  await updateDailyLog(date, (log) => {
    const current = log.habits?.[gymHabit.id];
    if (isHabitDone(gymHabit, current)) return log;
    return { ...log, habits: { ...log.habits, [gymHabit.id]: isNumericHabit(gymHabit.type) ? Number(current || 0) + 1 : true } };
  });
}

export function sincronizzaOra(giorni) {
  return sincronizzaLyfta({ giorni, updateDailyLog, segnaPalestra });
}
