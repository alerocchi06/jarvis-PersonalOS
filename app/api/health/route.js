import { NextResponse } from "next/server";
import { readDailyLogs } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Pura aggregazione dei log giornalieri che Nutrizione ha già prodotto:
// niente modello, niente scrittura (Parte 5.6). Le medie contano solo i
// giorni con almeno un pasto registrato — un giorno senza dati è un giorno
// in cui non hai registrato, non un giorno in cui non hai mangiato.
export async function GET(request) {
  try {
    const rawDays = Number(new URL(request.url).searchParams.get("days"));
    const days = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 30 ? Math.floor(rawDays) : 30;
    const todayKey = getTodayKey();
    const fromKey = new Date(Date.parse(`${todayKey}T12:00:00Z`) - (days - 1) * 86400000).toISOString().slice(0, 10);

    // Solo pasti e salute: abitudini e medicine di 30 giorni non servono qui.
    const logs = await readDailyLogs(fromKey, todayKey, { columns: "date,meals,health" });

    // Una riga esiste se c'è almeno un pasto o un dato di Salute (peso) per
    // quel giorno — sono due fonti indipendenti, non sempre coincidono.
    const rows = logs
      .filter(
        (log) =>
          (log.meals || []).length > 0 ||
          log.health?.weight != null ||
          log.health?.bodyFat != null ||
          log.health?.steps != null ||
          log.health?.activeEnergy != null ||
          log.health?.sleepHours != null ||
          log.health?.mood != null ||
          log.health?.restingHeartRate != null ||
          log.health?.hrv != null ||
          (log.health?.watchWorkouts || []).length > 0 ||
          (log.health?.workouts || []).length > 0
      )
      .map((log) => {
        const meals = log.meals || [];
        const totals = meals.reduce(
          (acc, m) => ({
            calories: acc.calories + (m.calories || 0),
            protein: acc.protein + (m.protein || 0),
            carbs: acc.carbs + (m.carbs || 0),
            fat: acc.fat + (m.fat || 0),
          }),
          { calories: 0, protein: 0, carbs: 0, fat: 0 }
        );
        return {
          date: log.date,
          ...totals,
          mealsCount: meals.length,
          meals,
          // Uno 0 per il peso non è mai un dato vero (nessuno pesa 0kg) — è
          // quello che manda la Scorciatoia quando oggi non c'è una pesata,
          // invece di ometterlo del tutto. Trattarlo come "manca" fa risalire
          // chi legge all'ultimo peso vero, invece di mostrare 0kg oggi.
          // Arrotondato ai centesimi anche qui (non solo all'importazione) per
          // i dati già salvati con più cifre prima di questo controllo.
          weight: log.health?.weight ? Math.round(log.health.weight * 100) / 100 : null,
          // dalla bilancia (RENPHO → Salute): grasso corporeo in % e massa magra in kg
          bodyFat: log.health?.bodyFat ?? null,
          leanMass: log.health?.leanMass ?? null,
          steps: log.health?.steps ?? null,
          activeEnergy: log.health?.activeEnergy ?? null,
          // ore dormite la notte che finisce quel giorno (dalla Scorciatoia o scritte a mano) e umore di fine giornata (1-5)
          sleepHours: log.health?.sleepHours ?? null,
          mood: log.health?.mood ?? null,
          // dall'Apple Watch (Scorciatoia di Salute): battito a riposo (bpm), HRV (ms) e gli allenamenti del giorno
          restingHeartRate: log.health?.restingHeartRate ?? null,
          hrv: log.health?.hrv ?? null,
          watchWorkouts: log.health?.watchWorkouts || [],
          workouts: log.health?.workouts || [],
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    // Le medie di calorie e macro restano sui soli giorni con pasti registrati
    // (regola della Parte 5.6) — il peso è una colonna a parte, indipendente.
    const nutritionRows = rows.filter((r) => r.mealsCount > 0);
    const count = nutritionRows.length;
    const sum = (key) => nutritionRows.reduce((s, r) => s + r[key], 0);
    const averages = count
      ? {
          calories: Math.round(sum("calories") / count),
          protein: Math.round(sum("protein") / count),
          carbs: Math.round(sum("carbs") / count),
          fat: Math.round(sum("fat") / count),
        }
      : { calories: 0, protein: 0, carbs: 0, fat: 0 };

    return NextResponse.json({ rows, averages, registeredDays: count });

  } catch (error) {
    console.error("GET /api/health fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
