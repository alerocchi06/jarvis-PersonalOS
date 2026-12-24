import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";

// Stesso schema di app/api/habits/route.js — "preso oggi" vive nel log
// giornaliero (mai nel profilo, che descrive la dieta in generale, non
// cosa è successo un giorno preciso), con la data calcolata dall'unica
// funzione che usa il fuso di USER_TIMEZONE.
export async function GET() {
  try {
    const date = getTodayKey();
    const log = await readDailyLog(date);
    return NextResponse.json({ date, medicines: log.medicines || {} });
  } catch (error) {
    console.error("GET /api/medicines fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    // una o più medicine in UNA scrittura sola: mandate una per richiesta tutte insieme, se ne salvava una (le altre si sovrascrivevano)
    const names = (Array.isArray(body?.names) ? body.names : [body?.name]).map((n) => (typeof n === "string" ? n.trim() : "")).filter(Boolean);

    if (!names.length || !("taken" in (body || {}))) {
      return NextResponse.json({ error: "servono name e taken" }, { status: 400 });
    }

    const date = getTodayKey();
    const updated = await updateDailyLog(date, (log) => {
      const medicines = { ...log.medicines };
      for (const name of names) {
        if (body.taken) medicines[name] = new Date().toISOString();
        else delete medicines[name];
      }
      return { ...log, medicines };
    });

    return NextResponse.json({ date, medicines: updated.dailyLogs[date].medicines });
  } catch (error) {
    console.error("POST /api/medicines fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
