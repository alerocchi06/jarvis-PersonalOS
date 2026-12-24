import { NextResponse } from "next/server";
import { completeTaskAtomic, readTaskById, minPositionInFascia, insertTaskFull, addRegistryEntry } from "@/lib/store";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Completamento atomico su singola tabella: impedisce doppie copie su task ricorrenti
// anche sotto doppio tocco o retry paralleli, ed evita il giro updateState() su 10 tabelle.
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const completedAt = new Date().toISOString();
    const closed = await completeTaskAtomic(id, completedAt);

    if (!closed) {
      const existing = await readTaskById(id);
      if (!existing) return NextResponse.json({ error: "non trovato" }, { status: 404 });
      return NextResponse.json({ ...existing, regenerated: null });
    }

    let regenerated = null;
    if (closed.recurrence) {
      const minPos = await minPositionInFascia(closed.fascia);
      regenerated = await insertTaskFull({
        ...closed,
        id: crypto.randomUUID(),
        completedAt: null,
        createdAt: completedAt,
        position: minPos - 1,
      });
    }

    await addRegistryEntry({ type: "task_completed", detail: closed.title, at: completedAt }).catch(() => {});
    // le regole "se… allora…" dell'utente (lib/automazioni.js): solo alla prima chiusura, mai a un doppio tocco
    await eseguiAutomazioni({ tipo: "task_chiuso", testo: closed.title, progetto: closed.progetto || null });
    return NextResponse.json({ ...closed, regenerated });
  } catch (error) {
    console.error("POST /api/tasks/[id]/complete fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
