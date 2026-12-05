import { NextResponse } from "next/server";
import { readDizionario, addDizionarioVoce, deleteDizionarioVoce } from "@/lib/store";
import { nuovaVoce, testoVoce, vociDalleNote } from "@/lib/dizionario";

// Il dizionario personale (5 dic 2026, lib/dizionario.js). Dietro il login come ogni rotta /api.
//   GET → { voci: [{ id, parola, significato }] }      POST { parola, significato } → { voce }      DELETE { id }
export async function GET() {
  try {
    return NextResponse.json({ voci: vociDalleNote(await readDizionario()) });
  } catch (error) {
    console.error("GET /api/dizionario fallita:", error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const v = nuovaVoce(body?.parola, body?.significato);
  if (v.errore) return NextResponse.json({ error: v.errore }, { status: 400 });
  try {
    const nota = await addDizionarioVoce(testoVoce(v));
    return NextResponse.json({ voce: { id: nota.id, ...v } });
  } catch (error) {
    console.error("POST /api/dizionario fallita:", error);
    return NextResponse.json({ error: "salvataggio non riuscito" }, { status: 500 });
  }
}

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "serve l'id" }, { status: 400 });
  try {
    return NextResponse.json({ ok: await deleteDizionarioVoce(id) });
  } catch (error) {
    console.error("DELETE /api/dizionario fallita:", error);
    return NextResponse.json({ error: "cancellazione non riuscita" }, { status: 500 });
  }
}
