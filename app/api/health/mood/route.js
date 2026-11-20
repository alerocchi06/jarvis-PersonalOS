import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Umore di fine giornata, da 1 (pessima) a 5 (ottima): un tocco solo nel
// rituale "Chiudi la giornata", salvato nel log del giorno accanto a peso
// e passi (health.mood). Letto solo quando si apre il rituale, mai in
// automatico; "La tua settimana" ne fa la media.
export async function GET() {
  const date = getTodayKey();
  const log = await readDailyLog(date);
  return NextResponse.json({ date, mood: log.health?.mood ?? null });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const mood = Number(body?.mood);
  if (!Number.isInteger(mood) || mood < 1 || mood > 5) {
    return NextResponse.json({ error: "mood deve essere un intero da 1 a 5" }, { status: 400 });
  }
  const date = getTodayKey();
  const updated = await updateDailyLog(date, (log) => ({
    ...log,
    health: { ...log.health, mood },
  }));
  return NextResponse.json({ date, mood: updated.dailyLogs[date].health?.mood ?? mood });
}
