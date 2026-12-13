import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { runMailDigest } from "@/lib/mailDigestJob";

export const maxDuration = 60;

// Il riepilogo quotidiano della posta (richiesto dall'utente, 6 nov 2026): ogni mattina
// Jarvis legge le email delle ultime 24 ore e manda una notifica con quelle importanti.
// Sola lettura sulla casella. Protetta da CRON_SECRET come le altre; con ?prova=1 calcola
// il testo e lo restituisce senza mandare niente. Spegnibile con MAIL_DIGEST=off.
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  if (process.env.MAIL_DIGEST === "off") return NextResponse.json({ ok: true, skipped: "riepilogo posta spento" });
  const { status, body } = await runMailDigest({ prova: request.nextUrl.searchParams.get("prova") === "1" });
  return NextResponse.json(body, { status });
}
