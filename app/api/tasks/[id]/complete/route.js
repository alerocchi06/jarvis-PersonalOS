import { NextResponse } from "next/server";
import { updateState } from "@/lib/store";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Completare non cancella: l'elemento resta nei dati con la data di
// completamento, e l'evento finisce nel registro (Parte 5.4).
//
// Un task ricorrente, completandosi, ne genera subito un altro identico
// (stessa fascia, non ancora completato) — i task non hanno una data
// propria nel modello dati attuale, quindi "ricorrenza" qui non è
// agganciata al calendario: è "si ripresenta ogni volta che la chiudi",
// non "ricompare esattamente domani". Onesto anche se meno preciso di
// una vera pianificazione a date.
export async function POST(request, { params }) {
  try {

    const { id } = await params;
    let updated = null;
    let regenerated = null;
    let appenaChiuso = false;

    await updateState((state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return state;

      const original = state.tasks[idx];
      // Già completato (doppio tocco, retry di rete): niente da fare — e
      // soprattutto niente seconda copia di un task ricorrente.
      if (original.completedAt) {
        updated = original;
        return state;
      }

      const completedAt = new Date().toISOString();
      appenaChiuso = true;
      updated = { ...original, completedAt };
      let tasks = state.tasks.map((t, i) => (i === idx ? updated : t));

      if (original.recurrence) {
        regenerated = {
          ...original,
          id: crypto.randomUUID(),
          completedAt: null,
          createdAt: completedAt,
          position: nextPosition(tasks, original.fascia),
        };
        tasks = [...tasks, regenerated];
      }

      const registry = [
        ...state.registry,
        { id: crypto.randomUUID(), type: "task_completed", detail: updated.title, at: completedAt },
      ];
      return { ...state, tasks, registry };
    });

    if (!updated) return NextResponse.json({ error: "non trovato" }, { status: 404 });
    // le regole "se… allora…" dell'utente (lib/automazioni.js): solo alla prima chiusura, mai a un doppio tocco
    if (appenaChiuso) await eseguiAutomazioni({ tipo: "task_chiuso", testo: updated.title, progetto: updated.progetto || null });
    return NextResponse.json({ ...updated, regenerated });

  } catch (error) {
    console.error("POST /api/tasks/[id]/complete fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

function nextPosition(tasks, fascia) {
  const inFascia = tasks.filter((t) => t.fascia === fascia && !t.completedAt);
  if (inFascia.length === 0) return 0;
  return Math.min(...inFascia.map((t) => t.position)) - 1;
}
