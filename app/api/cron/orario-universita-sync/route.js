import { NextResponse } from "next/server";
import { sincronizzaOrario, orarioConfigurato } from "@/lib/orarioUniversitaServer";

export const maxDuration = 30;

// Ogni mattina: riallinea l'orario delle lezioni con l'università (cambi di aula, nuove lezioni). Protetta da CRON_SECRET come gli altri cron.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  if (!orarioConfigurato()) return NextResponse.json({ ok: true, skipped: "l'università non collegata" });
  try {
    return NextResponse.json(await sincronizzaOrario());
  } catch (error) {
    console.error("GET /api/cron/orario-universita-sync fallita:", error?.message || error);
    return NextResponse.json({ ok: false, error: "sincronizzazione non riuscita" }, { status: 502 });
  }
}
