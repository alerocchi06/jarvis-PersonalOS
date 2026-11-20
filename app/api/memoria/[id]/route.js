import { NextResponse } from "next/server";
import { deleteMemoryEntry, updateMemoryText } from "@/lib/store";

// Una nota sbagliata (una prova, un refuso) si toglie da Review — solo le
// voci con destinazione "memoria": task, spese e il resto si cancellano
// dalle loro schede, e la loro riga in memoria resta il contesto per le
// domande.
export async function DELETE(_request, { params }) {
  const { id } = await params;
  const ok = await deleteMemoryEntry(id);
  if (!ok) return NextResponse.json({ error: "non trovata" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// Etichette libere (item 58): il testo intero, con la riga delle
// etichette già ricalcolata — vedi noteWithTags/tagsFrom in
// components/ScreenReview.js, stessa convenzione dei task.
export async function PATCH(request, { params }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.text !== "string" || !body.text.trim()) {
    return NextResponse.json({ error: "serve un testo" }, { status: 400 });
  }
  const note = await updateMemoryText(id, body.text);
  if (!note) return NextResponse.json({ error: "non trovata" }, { status: 404 });
  return NextResponse.json(note);
}
