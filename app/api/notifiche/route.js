import { NextResponse } from "next/server";
import { readNotifiche, segnaNotificheLette } from "@/lib/store";

// La pagina Notifiche (lib/notifica.js salva, qui si legge): le ultime e quante sono da leggere.
export async function GET() {
  try {
    return NextResponse.json(await readNotifiche({ limit: 60 }));
  } catch (error) {
    console.error("GET /api/notifiche fallita:", error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

// { ids: [...] } segna quelle come lette; senza ids le segna tutte.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === "string").slice(0, 100) : undefined;
  try {
    await segnaNotificheLette(ids);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/notifiche fallita:", error);
    return NextResponse.json({ error: "scrittura non riuscita" }, { status: 500 });
  }
}
