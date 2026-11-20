import { NextResponse } from "next/server";
import { updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { estimateMeal } from "@/lib/nutrition";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  if (!description) return NextResponse.json({ error: "descrizione mancante" }, { status: 400 });

  // Un suggerimento di /api/nutrition/suggest porta già le sue macro —
  // le usa direttamente invece di richiamare il modello una seconda volta
  // per la stessa cosa.
  const given = body?.macros;
  const hasGivenMacros = given && [given.calories, given.protein, given.carbs, given.fat].every(Number.isFinite);
  // Quando il pasto viene dalla scheda "La mia dieta", il chiamante passa
  // il totale kcal della dieta e le descrizioni degli altri pasti di oggi
  // — vedi il commento su estimateMeal in lib/nutrition.js per il perché.
  const dietContext =
    Number.isFinite(Number(body?.dietTotalKcal)) && Array.isArray(body?.dietOtherMeals) && body.dietOtherMeals.length > 0
      ? { totalKcal: Number(body.dietTotalKcal), otherMeals: body.dietOtherMeals.filter((m) => typeof m === "string" && m.trim()) }
      : null;
  const macros = hasGivenMacros
    ? { calories: given.calories, protein: given.protein, carbs: given.carbs, fat: given.fat, estimated: true }
    : await estimateMeal(description, dietContext);
  const date = getTodayKey();
  // Da quale riga della dieta arriva (colazione, pranzo…): resta scritto
  // sul pasto, così la spunta "registrato" in Salute sopravvive alla
  // chiusura dell'app — si rilegge dai pasti di oggi, non dalla memoria
  // della sessione.
  const DIET_KEYS = ["colazione", "spuntinoMattina", "pranzo", "spuntinoPomeriggio", "cena"];
  const dietMealKey = DIET_KEYS.includes(body?.dietMealKey) ? body.dietMealKey : undefined;
  const meal = { id: crypto.randomUUID(), time: new Date().toISOString(), name: description, ...macros, ...(dietMealKey ? { dietMealKey } : {}) };

  const updated = await updateDailyLog(date, (log) => ({ ...log, meals: [...(log.meals || []), meal] }));
  return NextResponse.json({ date, meals: updated.dailyLogs[date].meals });
}
