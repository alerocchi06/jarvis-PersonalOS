import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { finishMacCommand } from "@/lib/store";

export const dynamic = "force-dynamic";

// Il programma sul Mac racconta com'è andata: { id, ok, esito }.
export async function POST(request) {
  if (!macAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id) return NextResponse.json({ error: "id mancante" }, { status: 400 });
  try {
    await finishMacCommand(body.id, { ok: body.ok === true, esito: body.esito });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("mac/esito fallita:", error);
    return NextResponse.json({ error: "errore interno" }, { status: 500 });
  }
}
