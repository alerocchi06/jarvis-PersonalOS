import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { syncBank, bankConfigured } from "@/lib/bank";

export const maxDuration = 60;

// Una volta al giorno (le banche limitano gli accessi automatici): protetta
// da CRON_SECRET come gli altri cron.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  if (!bankConfigured()) return NextResponse.json({ ok: true, skipped: "banca non configurata" });
  try {
    const result = await syncBank();
    return NextResponse.json(result);
  } catch (error) {
    console.error("GET /api/cron/bank-sync fallita:", error);
    return NextResponse.json({ ok: false, error: error.message || "errore interno" }, { status: 500 });
  }
}
