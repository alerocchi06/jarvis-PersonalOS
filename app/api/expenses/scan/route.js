import { NextResponse } from "next/server";
import { scanReceipt } from "@/lib/receipt";
import { validateImagePayload } from "@/lib/imageUpload";

export const maxDuration = 60;

// Legge una foto di scontrino, non registra niente — l'utente rivede le
// righe estratte e decide cosa tenere prima che diventino spese vere
// (POST /api/expenses, già collegato al Polso finanziario).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const { error, base64Image, mediaType } = validateImagePayload(body);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const result = await scanReceipt(base64Image, mediaType);
  if (result.items.length === 0) {
    return NextResponse.json({ error: "non sono riuscito a leggere nessuna voce da questo scontrino" }, { status: 502 });
  }

  return NextResponse.json(result);
}
