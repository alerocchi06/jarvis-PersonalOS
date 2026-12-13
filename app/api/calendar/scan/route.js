import { NextResponse } from "next/server";
import { extractEventFromInvite } from "@/lib/inviteScan";
import { validateImagePayload } from "@/lib/imageUpload";

export const maxDuration = 60;

const MAX_IMAGES = 3;

// Legge una foto di un invito e restituisce una bozza — non scrive
// niente in calendario da sola: la conferma esplicita passa da
// POST /api/appointments, come ogni altra scrittura in questo progetto.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const rawImages = Array.isArray(body?.images) ? body.images : [];
  if (rawImages.length === 0) {
    return NextResponse.json({ error: "serve almeno una foto" }, { status: 400 });
  }
  if (rawImages.length > MAX_IMAGES) {
    return NextResponse.json({ error: `al massimo ${MAX_IMAGES} foto per volta` }, { status: 400 });
  }

  const images = [];
  for (const img of rawImages) {
    const { error, base64Image, mediaType } = validateImagePayload(img);
    if (error) return NextResponse.json({ error }, { status: 400 });
    images.push({ base64Image, mediaType });
  }

  const draft = await extractEventFromInvite(images);
  if (!draft) {
    return NextResponse.json({ error: "non sono riuscito a leggere questo invito — riprova con una foto più nitida" }, { status: 502 });
  }

  return NextResponse.json({ draft });
}
