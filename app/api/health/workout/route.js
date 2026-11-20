import { NextResponse } from "next/server";
import { updateDailyLog, readProfile } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { isNumericHabit, isHabitDone } from "@/lib/habits";

// Log palestra (item 49): esercizio, serie, ripetizioni, peso — dentro
// health.workouts del giorno, un array in più nello stesso JSON che già
// tiene peso/passi/energia attiva. Nessuna tabella nuova, nessun rischio
// di rompere le altre scritture di daily_logs.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const exercise = typeof body?.exercise === "string" ? body.exercise.trim() : "";
  const sets = Number(body?.sets);
  const reps = Number(body?.reps);
  const weight = body?.weight != null ? Number(body.weight) : null;
  if (!exercise || !Number.isFinite(sets) || sets <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return NextResponse.json({ error: "servono esercizio, serie e ripetizioni" }, { status: 400 });
  }

  const date = getTodayKey();
  const entry = { exercise, sets, reps, weight: Number.isFinite(weight) ? weight : null, at: new Date().toISOString() };

  const updated = await updateDailyLog(date, (log) => ({
    ...log,
    health: { ...log.health, workouts: [...(log.health?.workouts || []), entry] },
  }));

  // Item 51: un allenamento segnato marca da sola l'abitudine "palestra",
  // se esiste — per nome, non un id fisso (l'utente la chiama come vuole).
  // Ottimistico e silenzioso: se non c'è quella abitudine, non succede
  // nulla, non è un errore.
  try {
    const profile = await readProfile({ light: true });
    const gymHabit = (profile.habits || []).find((h) => h.id.toLowerCase().includes("palestra") || (h.name || "").toLowerCase().includes("palestra"));
    if (gymHabit) {
      const current = updated.dailyLogs[date].habits?.[gymHabit.id];
      if (!isHabitDone(gymHabit, current)) {
        const nextValue = isNumericHabit(gymHabit.type) ? Number(current || 0) + 1 : true;
        await updateDailyLog(date, (log) => ({ ...log, habits: { ...log.habits, [gymHabit.id]: nextValue } }));
      }
    }
  } catch (error) {
    console.error("collegamento all'abitudine palestra fallito (non bloccante):", error);
  }

  return NextResponse.json({ entry });
}

// Toglie una voce già registrata (un errore di battitura, un peso
// sbagliato) — identificata da "at" (il timestamp con cui è stata
// creata), non da un indice: l'array può essere riletto tra un tocco e
// l'altro, un indice rischierebbe di cancellare quella sbagliata.
export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const at = searchParams.get("at");
  if (!at) return NextResponse.json({ error: "serve \"at\"" }, { status: 400 });

  const date = getTodayKey();
  await updateDailyLog(date, (log) => ({
    ...log,
    health: { ...log.health, workouts: (log.health?.workouts || []).filter((w) => w.at !== at) },
  }));
  return NextResponse.json({ ok: true });
}
