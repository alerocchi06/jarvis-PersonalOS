import { NextResponse } from "next/server";
import { translateToEnglishForSpeech } from "@/lib/translate";

// Solo per la voce delle risposte alle domande (CaptureBar.js) — lo
// schermo resta in italiano, questa rotta serve solo a dare a ElevenLabs
// un testo inglese da leggere. Mai chiamata al caricamento della pagina,
// solo dopo una risposta vera del modello.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "testo mancante" }, { status: 400 });
  const translated = await translateToEnglishForSpeech(text);
  return NextResponse.json({ translated });
}
