import { NextResponse } from "next/server";
import { readTaskById, deleteOpenTaskAtomic, insertTaskFull } from "@/lib/store";

// "Salta questa volta" per un task ricorrente su singola tabella (atomico, evita updateState 10 tabelle).
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const original = await readTaskById(id);
    if (!original || !original.recurrence || original.completedAt) {
      return NextResponse.json({ error: "non trovato, non ricorrente, o già chiuso" }, { status: 400 });
    }

    const removed = await deleteOpenTaskAtomic(id);
    if (!removed) {
      return NextResponse.json({ error: "non trovato, non ricorrente, o già chiuso" }, { status: 400 });
    }

    const regenerated = await insertTaskFull({
      ...removed,
      id: crypto.randomUUID(),
      completedAt: null,
      createdAt: new Date().toISOString(),
      position: removed.position,
    });
    return NextResponse.json(regenerated);
  } catch (error) {
    console.error("POST /api/tasks/[id]/skip fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
