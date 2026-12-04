import { NextResponse } from "next/server";
import { leggiPiano } from "@/lib/importaPianoServer";
import { MAX_TESTO } from "@/lib/importaPiano";

export const maxDuration = 60;

// Legge un piano di studi incollato e restituisce l'ANTEPRIMA (lezioni, esami, eventi, dubbi): non scrive niente.
// Il salvataggio passa da /api/importa-piano/salva, dopo che l'utente ha controllato l'anteprima.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const testo = typeof body?.testo === "string" ? body.testo.trim() : "";
  if (testo.length < 10) return NextResponse.json({ error: "incolla il testo del piano di studi" }, { status: 400 });
  if (testo.length > MAX_TESTO) return NextResponse.json({ error: `testo troppo lungo: al massimo ${MAX_TESTO} caratteri per volta` }, { status: 400 });
  try {
    const anteprima = await leggiPiano(testo);
    if (!anteprima) return NextResponse.json({ error: "non sono riuscito a leggere il piano — riprova tra poco" }, { status: 502 });
    return NextResponse.json(anteprima);
  } catch (error) {
    console.error("POST /api/importa-piano fallita:", error?.message || error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}
