import { NextResponse } from "next/server";
import { readDailyLog, readProfile } from "@/lib/store";
import { getTodayKey, getCurrentHour } from "@/lib/date";
import { suggestMeal } from "@/lib/nutrition";

// Non registra niente — solo un suggerimento, calcolato sul residuo di oggi.
// L'utente decide se aggiungerlo davvero (stessa rotta di stima, /api/nutrition/estimate).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  // "Un altro" manda anche i nomi già proposti in questo giro — non solo i
  // pasti già registrati oggi, altrimenti due suggerimenti di fila
  // potevano ripetersi identici prima ancora di essere aggiunti.
  const excludeNames = Array.isArray(body?.excludeNames) ? body.excludeNames.filter((n) => typeof n === "string") : [];

  const [profile, log] = await Promise.all([readProfile(), readDailyLog(getTodayKey())]);
  const calorieGoal = profile.calorieGoal || 0;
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

  const remainingCalories = Math.max(0, calorieGoal - totals.calories);
  if (calorieGoal <= 0) {
    return NextResponse.json({ error: "imposta prima un obiettivo di calorie giornaliero" }, { status: 400 });
  }

  const recentNames = [...new Set([...meals.map((m) => m.name), ...excludeNames])];

  const result = await suggestMeal({
    remainingCalories,
    calorieGoal,
    proteinSoFar: totals.protein,
    carbsSoFar: totals.carbs,
    fatSoFar: totals.fat,
    hour: getCurrentHour(),
    recentNames,
  });

  if (!result) {
    return NextResponse.json({ error: "non sono riuscito a trovare un suggerimento — riprova" }, { status: 502 });
  }

  return NextResponse.json(result);
}
