import { NextResponse } from "next/server";
import { readUniversitaRaw, writeUniversitaRaw, readTasksForList } from "@/lib/store";
import { progresso, togliMissione } from "@/lib/missione";

export const dynamic = "force-dynamic";

// Le missioni (vedi lib/missione.js) con l'avanzamento calcolato dai task veri (lettura mirata sulla sola colonna university).
export async function GET() {
  try {
    const [uni, tasks] = await Promise.all([readUniversitaRaw(), readTasksForList()]);
    const missioni = (uni?.missioni || []).map((m) => progresso(m, tasks));
    return NextResponse.json({ missioni });
  } catch (error) {
    console.error("GET /api/missioni fallita:", error);
    return NextResponse.json({ error: "non riesco a leggere le missioni" }, { status: 500 });
  }
}

// Toglie una missione dall'elenco (i suoi task restano dove sono), senza leggere le altre 9 tabelle.
export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id mancante" }, { status: 400 });
  try {
    const uni = await readUniversitaRaw();
    await writeUniversitaRaw({ ...(uni || {}), missioni: togliMissione(uni?.missioni, id) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/missioni fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a toglierla" }, { status: 500 });
  }
}
