import { NextResponse } from "next/server";
import { recordFieldCorrection } from "@/lib/store";

// Chiamata dalle schede quando l'utente corregge a mano un valore appena
// letto dalla cattura (per ora solo l'importo di una spesa, vedi
// CardSpese.js) — vedi lib/classify.js per come viene riusata.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const { field, text, wrongValue, correctValue } = body || {};
  if (!field || !text || wrongValue == null || correctValue == null) {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }
  await recordFieldCorrection({ field, text, wrongValue, correctValue });
  return NextResponse.json({ ok: true });
}
