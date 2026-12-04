import { NextResponse } from "next/server";
import { leggiListe, applicaOp, listeDeiCollegati, opSuCollegato } from "@/lib/listeCondiviseServer";

// Liste condivise (dic 2026): GET → le mie liste e quelle dei Jarvis collegati; POST { op, peerId? } → un'operazione su una mia
// lista (o, con peerId, su una lista di un Jarvis collegato). Dietro il login, come ogni rotta dell'app.
export async function GET() {
  try {
    const [mie, collegati] = await Promise.all([leggiListe(), listeDeiCollegati().catch(() => [])]);
    return NextResponse.json({ mie, collegati }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/liste fallita:", error?.message || error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.op || typeof body.op !== "object") return NextResponse.json({ error: "serve op" }, { status: 400 });
  try {
    if (body.peerId) return NextResponse.json({ liste: await opSuCollegato(String(body.peerId), body.op) });
    return NextResponse.json({ liste: await applicaOp(body.op) });
  } catch (error) {
    console.error("POST /api/liste fallita:", error?.message || error);
    return NextResponse.json({ error: "non riuscito" }, { status: 502 });
  }
}
