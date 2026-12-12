import { NextResponse } from "next/server";
import { readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { preparaPastiCopiati } from "@/lib/codiceBarre";

// Copia i pasti registrati ieri nella giornata di oggi (saltando eventuali pasti già presenti oggi).
export async function POST() {
  try {
    const oggi = getTodayKey();
    const ieri = new Date(Date.parse(`${oggi}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    const logIeri = await readDailyLog(ieri);
    const pastiIeri = logIeri?.meals || [];
    if (!pastiIeri.length) {
      return NextResponse.json({ date: oggi, copied: 0, message: "Nessun pasto registrato ieri" });
    }
    let aggiunti = [];
    const updated = await updateDailyLog(oggi, (log) => {
      aggiunti = preparaPastiCopiati(pastiIeri, log.meals || []);
      if (!aggiunti.length) return log;
      return { ...log, meals: [...(log.meals || []), ...aggiunti] };
    });
    return NextResponse.json({
      date: oggi,
      copied: aggiunti.length,
      meals: updated.dailyLogs[oggi].meals,
      message: aggiunti.length ? null : "I pasti di ieri sono già tutti registrati oggi",
    });
  } catch (error) {
    console.error("POST /api/nutrition/copy-yesterday fallita:", error);
    return NextResponse.json({ error: "errore nella copia dei pasti" }, { status: 500 });
  }
}
