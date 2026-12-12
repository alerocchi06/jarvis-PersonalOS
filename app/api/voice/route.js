import { NextResponse } from "next/server";
import { synthesizeSpeech, VoiceQuotaExceededError } from "@/lib/voice";
import { preparaTestoVoce } from "@/lib/voceTesto";

// Chiamata solo dopo una risposta vera di Jarvis (mai al caricamento della
// pagina) — vedi lib/speech.js sul client, che la usa come ripiego se Deepgram manca o fallisce.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const grezzo = typeof body?.text === "string" ? body.text.trim() : "";
  const text = preparaTestoVoce(grezzo, "it");
  if (!text) return NextResponse.json({ error: "testo mancante" }, { status: 400 });

  try {
    const audio = await synthesizeSpeech(text);
    return new NextResponse(audio, { headers: { "Content-Type": "audio/mpeg" } });
  } catch (error) {
    if (error instanceof VoiceQuotaExceededError) {
      return NextResponse.json({ error: "quota_esaurita" }, { status: 429 });
    }
    console.error("sintesi vocale fallita:", error);
    return NextResponse.json({ error: "sintesi vocale fallita" }, { status: 500 });
  }
}
