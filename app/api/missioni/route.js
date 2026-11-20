import { NextResponse } from "next/server";
import { readProfile, readTasksForList, updateState } from "@/lib/store";
import { progresso, togliMissione } from "@/lib/missione";

export const dynamic = "force-dynamic";

// Le missioni (vedi lib/missione.js) con l'avanzamento calcolato dai task veri.
export async function GET() {
  try {
    const [profile, tasks] = await Promise.all([readProfile(), readTasksForList()]);
    const missioni = (profile.university?.missioni || []).map((m) => progresso(m, tasks));
    return NextResponse.json({ missioni });
  } catch (error) {
    console.error("GET /api/missioni fallita:", error);
    return NextResponse.json({ error: "non riesco a leggere le missioni" }, { status: 500 });
  }
}

// Toglie una missione dall'elenco (i suoi task restano dove sono).
export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id mancante" }, { status: 400 });
  try {
    await updateState((st) => ({ ...st, profile: { ...st.profile, university: { ...(st.profile.university || {}), missioni: togliMissione(st.profile.university?.missioni, id) } } }));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/missioni fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a toglierla" }, { status: 500 });
  }
}
