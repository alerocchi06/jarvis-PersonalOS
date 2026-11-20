import { NextResponse } from "next/server";
import { readNutritionTargets, readDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

export async function GET() {
  try {

    const date = getTodayKey();
    const [profile, log] = await Promise.all([readNutritionTargets(), readDailyLog(date)]);
    return NextResponse.json({
      date,
      meals: log.meals || [],
      calorieGoal: profile.calorieGoal || 0,
      // Target di proteine/carbo/grassi della dieta caricata in Salute, se
      // c'è — le barre dei macro li usano invece di una scala puramente
      // relativa (vedi CardNutrizione). Null se non è stata caricata nessuna
      // dieta: le barre tornano al comportamento di prima.
      macroTargets: profile.dietTarget
        ? { proteinG: profile.dietTarget.proteinG, carbsG: profile.dietTarget.carbsG, fatG: profile.dietTarget.fatG }
        : null,
      // Le kcal della dieta caricata: le legge anche la scheda Salute (grafico
      // delle calorie) senza dover scaricare tutto il profilo.
      dietKcal: profile.dietTarget?.kcal || null,
      vacationMode: profile.vacationMode === true,
      vacationUntil: profile.vacationUntil || null,
    });

  } catch (error) {
    console.error("GET /api/nutrition fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
