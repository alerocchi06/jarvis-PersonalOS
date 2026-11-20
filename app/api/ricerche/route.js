import { NextResponse } from "next/server";
import { createAssignment, readAssignments } from "@/lib/store";
import { creaPiano } from "@/lib/ricercaApprofonditaAI";
import { nuovaRicerca, MAX_ATTIVE } from "@/lib/ricercaApprofondita";

export const maxDuration = 60;

// Le ricerche approfondite (lib/ricercaApprofondita.js): GET le elenca (in corso e finite), POST ne avvia una nuova —
// prepara il piano (una chiamata veloce) e la lascia "active": i passi si fanno uno per volta con /api/ricerche/[id]/avanza,
// richiamato dalla pagina finché non è finita. Non invia, non prenota e non paga niente: cerca e riassume.
export async function GET() {
  try {
    const tutti = await readAssignments({ status: ["active", "done", "failed"] });
    return NextResponse.json({ ricerche: tutti.filter((a) => a.kind === "research" && a.params?.approfondita).map((a) => ({ id: a.id, stato: a.status, createdAt: a.createdAt, ...a.params.approfondita })) });
  } catch (error) {
    console.error("GET /api/ricerche fallita:", error);
    return NextResponse.json({ error: error.message || "lettura fallita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const obiettivo = typeof body?.obiettivo === "string" ? body.obiettivo.trim() : "";
  if (obiettivo.length < 8 || obiettivo.length > 240) return NextResponse.json({ error: "descrivi cosa vuoi ottenere (da 8 a 240 lettere)" }, { status: 400 });
  try {
    const attive = (await readAssignments({ status: ["active"] })).filter((a) => a.kind === "research" && a.params?.approfondita);
    if (attive.length >= MAX_ATTIVE) return NextResponse.json({ error: `hai già ${MAX_ATTIVE} ricerche in corso: aspetta che ne finisca una` }, { status: 429 });
    const piano = await creaPiano(obiettivo);
    if (!piano) return NextResponse.json({ error: "non sono riuscito a preparare il piano: riprova con parole diverse" }, { status: 502 });
    const a = await createAssignment({ kind: "research", title: obiettivo.slice(0, 120), status: "active", params: { approfondita: nuovaRicerca(obiettivo, piano) } });
    return NextResponse.json({ ricerca: { id: a.id, stato: a.status, createdAt: a.createdAt, ...a.params.approfondita } });
  } catch (error) {
    console.error("POST /api/ricerche fallita:", error);
    return NextResponse.json({ error: error.message || "avvio fallito" }, { status: 500 });
  }
}
