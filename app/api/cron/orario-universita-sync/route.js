import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { sincronizzaOrario, orarioConfigurato } from "@/lib/orarioUniversitaServer";

export const maxDuration = 30;

// Ogni mattina: riallinea l'orario delle lezioni con Ateneo (cambi di aula, nuove lezioni). Protetta da CRON_SECRET come gli altri cron.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  if (!orarioConfigurato()) return NextResponse.json({ ok: true, skipped: "Ateneo non collegata" });
  if (request.nextUrl?.searchParams?.get("prova") === "1") {
    return NextResponse.json({ ok: true, prova: true, configurato: true, scritto: false });
  }
  try {
    return NextResponse.json(await sincronizzaOrario());
  } catch (error) {
    console.error("GET /api/cron/orario-universita-sync fallita:", error?.message || error);
    return NextResponse.json({ ok: false, error: "sincronizzazione non riuscita" }, { status: 502 });
  }
}
