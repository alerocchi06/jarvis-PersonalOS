import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { redistributeMacros } from "@/lib/nutrition";

// Modifichi le calorie → il modello ridistribuisce i macro (Parte 5.5). Il
// client chiama questa rotta solo a digitazione conclusa.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const mealId = typeof body?.mealId === "string" ? body.mealId : null;
  const calories = Number(body?.calories);

  if (!mealId || !Number.isFinite(calories) || calories < 0) {
    return NextResponse.json({ error: "servono mealId e calories" }, { status: 400 });
  }

  const date = getTodayKey();
  const log = await readDailyLog(date);
  const existing = (log.meals || []).find((m) => m.id === mealId);
  if (!existing) return NextResponse.json({ error: "pasto non trovato" }, { status: 404 });

  const macros = await redistributeMacros(existing.name, calories, existing);
  let updatedMeal = null;

  const updated = await updateDailyLog(date, (l) => {
    const meals = (l.meals || []).map((m) => {
      if (m.id !== mealId) return m;
      updatedMeal = { ...m, ...macros };
      return updatedMeal;
    });
    return { ...l, meals };
  });

  return NextResponse.json({ date, meal: updatedMeal, meals: updated.dailyLogs[date].meals });
}
