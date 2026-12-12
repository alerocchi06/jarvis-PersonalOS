import { NextResponse } from "next/server";
import { readWeekReviewRaw, readDailyLog, readProfile } from "@/lib/store";
import { getTodayKey, inizioGiorno } from "@/lib/date";
import { isHabitDone } from "@/lib/habits";

export const dynamic = "force-dynamic";

// "Cosa ho fatto oggi" (item 57) in una riga sola — task, spese, pasti,
// abitudini di oggi messi insieme. Pura aggregazione di dati già letti
// altrove (readWeekReviewRaw da oggi a oggi, il log del giorno, le
// abitudini del profilo), nessuna tabella nuova.
export async function GET() {
  try {

    const today = getTodayKey();
    const [raw, log, profile] = await Promise.all([
      readWeekReviewRaw(inizioGiorno(today)),
      readDailyLog(today),
      readProfile({ light: true }),
    ]);
    const tasksDone = raw.completedAt.length;
    const spent = Math.round(raw.expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    const kcal = (log.meals || []).reduce((s, m) => s + (m.calories || 0), 0);
    const habitDefs = profile.habits || [];
    const habitsDone = habitDefs.filter((h) => isHabitDone(h, log.habits?.[h.id])).length;
    return NextResponse.json({
      tasksDone,
      spent,
      kcal,
      mealsCount: (log.meals || []).length,
      // gli esercizi segnati oggi in palestra (la casa fa festa al campo quando salgono)
      workoutsCount: (log.health?.workouts || []).length,
      habitsDone,
      habitsTotal: habitDefs.length,
    });

  } catch (error) {
    console.error("GET /api/today-summary fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
