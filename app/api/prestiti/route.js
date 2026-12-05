import { NextResponse } from "next/server";
import { readNoteDi, deleteNotaDi } from "@/lib/store";
import { prestitiDalleNote } from "@/lib/prestiti";

// Chi ha le mie cose (5 dic 2026, lib/prestiti.js). Si aggiungono dalla barra di cattura ("ho prestato il caricatore a Giulia");
// qui si leggono e si chiudono ("restituito"). Dietro il login come ogni rotta /api.
//   GET → { prestiti: [{ id, tipo: "dato"|"preso", cosa, chi, da }] }      DELETE { id }
export async function GET() {
  try {
    return NextResponse.json({ prestiti: prestitiDalleNote(await readNoteDi("prestito")) });
  } catch (error) {
    console.error("GET /api/prestiti fallita:", error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "serve l'id" }, { status: 400 });
  try {
    return NextResponse.json({ ok: await deleteNotaDi("prestito", id) });
  } catch (error) {
    console.error("DELETE /api/prestiti fallita:", error);
    return NextResponse.json({ error: "non riuscito" }, { status: 500 });
  }
}
