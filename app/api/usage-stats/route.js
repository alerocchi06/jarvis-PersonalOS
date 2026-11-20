import { NextResponse } from "next/server";
import { readUsageStats } from "@/lib/store";

export const dynamic = "force-dynamic";

const MILESTONES = [50, 100, 250, 500, 1000, 2000, 5000];

// "Da quanto usi Jarvis" (item 60) e traguardi silenziosi (item 61): un
// bollino discreto quando il totale di task chiusi tocca un numero
// tondo — nessun avviso, solo un dettaglio in più nella scheda.
export async function GET() {
  try {

    const stats = await readUsageStats();
    const daysUsing = stats.firstUsedAt
      ? Math.max(0, Math.floor((Date.now() - new Date(stats.firstUsedAt).getTime()) / 86400000))
      : null;
    const milestone = MILESTONES.includes(stats.totalTasksDone) ? stats.totalTasksDone : null;
    return NextResponse.json({ daysUsing, totalTasksDone: stats.totalTasksDone, milestone });

  } catch (error) {
    console.error("GET /api/usage-stats fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
