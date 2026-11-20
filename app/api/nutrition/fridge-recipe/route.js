import { NextResponse } from "next/server";
import { readDailyLog, readProfile } from "@/lib/store";
import { getTodayKey, getCurrentHour } from "@/lib/date";
import { suggestFridgeRecipe } from "@/lib/nutrition";

// "Jarvis, fammi una ricetta con quello che ho in frigo" (Algoritmo
// Svuota-Frigo) — non registra niente da sola, solo una proposta; parte
// solo da un tocco (Parte 6), mai al caricamento della pagina. La
// "dispensa" è la lista della spesa segnata "ce l'ho" (inStock) o "ne ho
// un po'" (haveAmount): nessuna tabella nuova, riusa dati già lì.
export async function POST() {
  try {

    const [profile, log] = await Promise.all([readProfile(), readDailyLog(getTodayKey())]);
    const calorieGoal = profile.calorieGoal || 0;
    if (calorieGoal <= 0) {
      return NextResponse.json({ error: "imposta prima un obiettivo di calorie giornaliero" }, { status: 400 });
    }

    const meals = log.meals || [];
    const totalsCalories = meals.reduce((acc, m) => acc + (m.calories || 0), 0);
    const remainingCalories = Math.max(0, calorieGoal - totalsCalories);

    const pantryItems = (profile.shoppingList || [])
      .filter((item) => item.inStock || item.haveAmount)
      .map((item) => (item.haveAmount ? `${item.name} (ne hai circa ${item.haveAmount}${item.unit || ""})` : item.name));

    const recipe = await suggestFridgeRecipe({
      pantryItems,
      remainingCalories,
      calorieGoal,
      hour: getCurrentHour(),
    });

    if (!recipe) {
      return NextResponse.json({ error: "non sono riuscito a trovare una ricetta — riprova" }, { status: 502 });
    }

    return NextResponse.json(recipe);

  } catch (error) {
    console.error("POST /api/nutrition/fridge-recipe fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
