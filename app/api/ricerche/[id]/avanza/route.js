import { NextResponse } from "next/server";
import { avanzaRicerca } from "@/lib/ricercaApprofonditaEsegui";

export const maxDuration = 60;

// Fa avanzare una ricerca di UN passo (la prossima domanda, oppure il rapporto finale). La pagina lo richiama finché non è finita.
export async function POST(request, { params }) {
  const { id } = await params;
  try {
    const r = await avanzaRicerca(id);
    if (r.errore) return NextResponse.json({ error: r.errore }, { status: 404 });
    return NextResponse.json(r);
  } catch (error) {
    console.error("POST /api/ricerche/[id]/avanza fallita:", error);
    return NextResponse.json({ error: "passo non riuscito" }, { status: 500 });
  }
}
