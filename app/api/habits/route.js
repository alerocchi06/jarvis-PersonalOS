import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog, readProfile } from "@/lib/store";
import { isHabitDone } from "@/lib/habits";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { getTodayKey } from "@/lib/date";

// Lo stato del giorno vive nel log giornaliero, con la data calcolata
// dall'unica funzione che usa il fuso di USER_TIMEZONE — mai la data del
// server (Parte 5.3).
export async function GET() {
  try {
    const date = getTodayKey();
    const log = await readDailyLog(date);
    return NextResponse.json({ date, habits: log.habits || {} });
  } catch (error) {
    console.error("GET /api/habits fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const habitId = typeof body?.habitId === "string" ? body.habitId : null;

    if (!habitId || !("value" in (body || {}))) {
      return NextResponse.json({ error: "servono habitId e value" }, { status: 400 });
    }
    // Un valore booleano (abitudine a spunta) o numerico (contatore/tempo) —
    // qualsiasi altra cosa (un oggetto, per esempio) finirebbe scritta senza
    // limiti nella colonna jsonb e sommata più avanti (Number(current||0)+1
    // in health/workout), producendo NaN in silenzio.
    const value = body.value;
    if (value !== null && typeof value !== "boolean" && !Number.isFinite(value)) {
      return NextResponse.json({ error: "value non valido" }, { status: 400 });
    }

    const date = getTodayKey();
    let prima;
    const updated = await updateDailyLog(date, (log) => {
      prima = log.habits?.[habitId];
      return { ...log, habits: { ...log.habits, [habitId]: body.value } };
    });

    // Le regole "se… allora…" dell'utente (lib/automazioni.js): solo quando l'abitudine PASSA a "fatta" in questo tocco.
    try {
      const abitudine = ((await readProfile({ light: true })).habits || []).find((h) => h.id === habitId);
      if (abitudine && !isHabitDone(abitudine, prima) && isHabitDone(abitudine, body.value)) {
        await eseguiAutomazioni({ tipo: "abitudine_fatta", testo: abitudine.name || habitId });
      }
    } catch (error) { console.error("regole sull'abitudine saltate:", error); }

    return NextResponse.json({ date, habits: updated.dailyLogs[date].habits });
  } catch (error) {
    console.error("POST /api/habits fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
