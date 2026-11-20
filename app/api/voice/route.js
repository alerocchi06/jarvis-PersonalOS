import { NextResponse } from "next/server";
import { synthesizeSpeech, VoiceQuotaExceededError } from "@/lib/voice";

// Chiamata solo dopo una risposta vera di Jarvis (mai al caricamento della
// pagina) — vedi lib/speech.js sul client, che qui prova prima e cade sulla
// voce di sistema se la quota è finita o qualcosa va storto.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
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
