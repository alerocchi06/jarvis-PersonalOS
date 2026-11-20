import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Stesso schema di app/api/habits/route.js — "preso oggi" vive nel log
// giornaliero (mai nel profilo, che descrive la dieta in generale, non
// cosa è successo un giorno preciso), con la data calcolata dall'unica
// funzione che usa il fuso di USER_TIMEZONE.
export async function GET() {
  const date = getTodayKey();
  const log = await readDailyLog(date);
  return NextResponse.json({ date, medicines: log.medicines || {} });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : null;

  if (!name || !("taken" in (body || {}))) {
    return NextResponse.json({ error: "servono name e taken" }, { status: 400 });
  }

  const date = getTodayKey();
  const updated = await updateDailyLog(date, (log) => {
    const medicines = { ...log.medicines };
    if (body.taken) {
      medicines[name] = new Date().toISOString();
    } else {
      delete medicines[name];
    }
    return { ...log, medicines };
  });

  return NextResponse.json({ date, medicines: updated.dailyLogs[date].medicines });
}
