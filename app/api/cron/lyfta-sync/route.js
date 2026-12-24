import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { sincronizzaOra } from "@/lib/lyftaServer";
import { lyftaConfigurata } from "@/lib/lyfta";

// Ogni sera: rete di sicurezza se non hai aperto la Palestra. Protetta da CRON_SECRET come gli altri cron.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }
  if (!lyftaConfigurata()) return NextResponse.json({ ok: true, skipped: "Lyfta non collegata" });
  if (request.nextUrl?.searchParams?.get("prova") === "1") {
    return NextResponse.json({ ok: true, prova: true, configurata: true, scritto: false });
  }
  try {
    return NextResponse.json(await sincronizzaOra(14));
  } catch (error) {
    console.error("GET /api/cron/lyfta-sync fallita:", error);
    return NextResponse.json({ ok: false, error: error.message || "errore interno" }, { status: 500 });
  }
}
