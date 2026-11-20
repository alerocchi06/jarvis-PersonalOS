import { NextResponse } from "next/server";
import { updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

const EDITABLE = ["name", "calories", "protein", "carbs", "fat", "estimated"];
const NUMERIC_FIELDS = ["calories", "protein", "carbs", "fat"];

// Modifica diretta di un pasto: usata quando si cambia un macro a mano — le
// calorie le ha già ricalcolate il client con la formula, qui si scrive e
// basta, nessuna chiamata al modello (Parte 5.5).
export async function PATCH(request, { params }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  // Le calorie/macro finiscono sommate in almeno cinque punti (Salute,
  // resoconto del giorno, suggerimenti, Svuota-frigo, il resoconto della
  // settimana) — un valore non numerico o negativo qui corromperebbe
  // silenziosamente tutti quei totali.
  for (const key of NUMERIC_FIELDS) {
    if (key in body && !(body[key] == null || (Number.isFinite(Number(body[key])) && Number(body[key]) >= 0))) {
      return NextResponse.json({ error: `${key} non valido` }, { status: 400 });
    }
  }

  const date = getTodayKey();
  let updatedMeal = null;

  const updated = await updateDailyLog(date, (log) => {
    const meals = (log.meals || []).map((m) => {
      if (m.id !== id) return m;
      const patch = {};
      for (const key of EDITABLE) if (key in body) patch[key] = body[key];
      for (const key of NUMERIC_FIELDS) if (key in patch && patch[key] != null) patch[key] = Number(patch[key]);
      updatedMeal = { ...m, ...patch };
      return updatedMeal;
    });
    return { ...log, meals };
  });

  if (!updatedMeal) return NextResponse.json({ error: "pasto non trovato" }, { status: 404 });
  return NextResponse.json({ date, meal: updatedMeal, meals: updated.dailyLogs[date].meals });
}

// Rimuove un pasto registrato per errore o duplicato.
export async function DELETE(request, { params }) {
  const { id } = await params;
  const date = getTodayKey();

  const updated = await updateDailyLog(date, (log) => ({
    ...log,
    meals: (log.meals || []).filter((m) => m.id !== id),
  }));

  return NextResponse.json({ date, meals: updated.dailyLogs[date].meals });
}
