import { NextResponse } from "next/server";
import { splitVoiceNote } from "@/lib/splitCapture";

// Solo la divisione, mai la scrittura — ogni frammento trovato passa poi
// dalla normale /api/capture, una alla volta, solo dopo che l'utente ha
// confermato di volerle registrare separatamente.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "testo mancante" }, { status: 400 });

  const fragments = await splitVoiceNote(text);
  return NextResponse.json({ fragments });
}
