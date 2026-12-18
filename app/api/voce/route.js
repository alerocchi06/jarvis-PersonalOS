import { NextResponse } from "next/server";
import { sintetizzaVoce, voceNeuraleConfigurata } from "@/lib/voceServer";

// La voce neurale di Jarvis: trasforma una frase in audio MP3 provando i motori configurati
// (Cartesia / Deepgram Aura-2 / Azure Speech) con ripiego automatico se uno ha un singhiozzo.
// Senza chiavi risponde 503 e il browser usa la voce di sistema.
const MAX_CARATTERI = 500;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const lingua = body?.lingua === "en" ? "en" : "it";
  const grezzo = typeof body?.testo === "string" ? body.testo.trim().slice(0, MAX_CARATTERI) : "";
  if (!grezzo) return NextResponse.json({ error: "serve un testo" }, { status: 400 });
  if (!voceNeuraleConfigurata()) return NextResponse.json({ error: "voce non configurata" }, { status: 503 });

  const esito = await sintetizzaVoce(grezzo, {
    voce: typeof body?.voce === "string" ? body.voce : "",
    lingua,
    maxChars: MAX_CARATTERI,
    stream: true,
    anteprima: body?.anteprima === true,
  });
  if (!esito) return NextResponse.json({ error: "voce non disponibile" }, { status: 502 });
  return new NextResponse(esito.stream || esito.buffer, {
    headers: { "Content-Type": esito.mime || "audio/mpeg", "Cache-Control": "private, max-age=86400" },
  });
}
