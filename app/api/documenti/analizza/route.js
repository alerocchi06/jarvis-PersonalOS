import { NextResponse } from "next/server";
import { analizzaDocumento } from "@/lib/documentiAnalisi";
import { validateImagePayload } from "@/lib/imageUpload";

export const maxDuration = 60;

// Legge un documento (foto o testo di un PDF) e restituisce cosa c'è scritto. NON registra niente: chi ha caricato il
// documento rivede le azioni proposte e conferma quelle che vuole (lib/documenti.js). Parte da un pulsante, mai da sola.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  let contenuto;
  if (typeof body?.testo === "string" && body.testo.trim().length >= 30) {
    contenuto = { testo: body.testo };
  } else {
    const { error, base64Image, mediaType } = validateImagePayload(body);
    if (error) return NextResponse.json({ error: "serve una foto o il testo di un PDF" }, { status: 400 });
    contenuto = { base64Image, mediaType };
  }
  try {
    const r = await analizzaDocumento(contenuto);
    if (r.errore) return NextResponse.json({ error: r.errore }, { status: 502 });
    return NextResponse.json({ doc: r.doc });
  } catch (error) {
    console.error("POST /api/documenti/analizza fallita:", error);
    return NextResponse.json({ error: "lettura del documento non riuscita" }, { status: 502 });
  }
}
