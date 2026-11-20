import { NextResponse } from "next/server";
import { runCapture } from "@/lib/capture";
import { MOVABLE_DESTINATIONS } from "@/lib/captureDestinations";

// Crea una cattura in una destinazione già decisa, senza richiamare il
// modello — usata dai prompt di CaptureBar che sanno già dove deve
// andare a finire il testo (es. "prepara un promemoria per prenotare").
const ALLOWED = MOVABLE_DESTINATIONS;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const destinazione = body?.destinazione;

  if (!text || !ALLOWED.includes(destinazione)) {
    return NextResponse.json({ error: "destinazione non supportata" }, { status: 400 });
  }

  const result = await runCapture(text, destinazione);
  return NextResponse.json(result);
}
