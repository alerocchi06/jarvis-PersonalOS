import { NextResponse } from "next/server";
import { restoreState } from "@/lib/store";

// Rilegge un file scaricato da qui (⬇ Scarica backup) e sovrascrive TUTTI
// i dati attuali con quelli del backup — non un'unione, una sostituzione:
// quello che c'è ora e non è nel backup sparisce. L'interfaccia (Impostazioni)
// chiede già conferma prima di mandare la richiesta; "confirm: true" nel
// corpo è un secondo cancello qui sul server, per chi chiamasse questa
// rotta senza passare da quella schermata (uno script, un test manuale).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || body.confirm !== true || !body.backup || typeof body.backup !== "object") {
    return NextResponse.json({ error: "serve { confirm: true, backup: {...} }" }, { status: 400 });
  }
  try {
    const counts = await restoreState(body.backup);
    return NextResponse.json({ ok: true, counts });
  } catch (error) {
    console.error("ripristino da backup fallito:", error);
    return NextResponse.json({ error: error.message || "ripristino fallito" }, { status: 500 });
  }
}
