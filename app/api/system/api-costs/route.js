import { NextResponse } from "next/server";
import { readRecentApiCalls } from "@/lib/store";

// Solo per Impostazioni — le ultime chiamate costose (con ricerca web) e
// il loro costo stimato, letto quando si apre la scheda, non un giro
// periodico.
export async function GET() {
  try {
    const calls = await readRecentApiCalls(30);
    const totalUsd = calls.reduce((sum, c) => sum + c.costUsd, 0);
    return NextResponse.json({ calls, totalUsd: Math.round(totalUsd * 1000) / 1000 });
  } catch (error) {
    console.error("registro chiamate API non raggiungibile:", error);
    return NextResponse.json({ calls: [], totalUsd: 0 });
  }
}
