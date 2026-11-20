import { NextResponse } from "next/server";
import { estimateMealFromImage } from "@/lib/nutrition";
import { validateImagePayload } from "@/lib/imageUpload";

// Legge una foto di un piatto (o di un'etichetta), non registra niente —
// l'utente rivede nome e macro stimati prima che diventino un pasto vero
// (POST /api/nutrition/estimate, che con macros già in mano non richiama
// il modello una seconda volta).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const { error, base64Image, mediaType } = validateImagePayload(body);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const result = await estimateMealFromImage(base64Image, mediaType);
  if (!result) {
    return NextResponse.json({ error: "non sono riuscito a leggere questa foto" }, { status: 502 });
  }

  return NextResponse.json(result);
}
