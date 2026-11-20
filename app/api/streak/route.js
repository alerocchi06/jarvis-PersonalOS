import { NextResponse } from "next/server";
import { readStreakDetails } from "@/lib/streak";

// Striscia in corso e record: 120 giorni di log (date + abitudini) a ogni
// lettura — troppo per viaggiare ogni 90 secondi dentro /api/profile,
// quando cambia solo quando si spunta un'abitudine (e lì la Home la
// aggiorna da sola, vedi DAY_DONE_EVENT). La Home la legge ogni dieci
// minuti e dopo ogni cattura.
export async function GET() {
  try {

    const { current, best, settimana } = await readStreakDetails();
    return NextResponse.json({ streak: current, bestStreak: best, settimana });

  } catch (error) {
    console.error("GET /api/streak fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
