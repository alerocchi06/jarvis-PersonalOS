import { NextResponse } from "next/server";
import { updateState } from "@/lib/store";

// "Salta questa volta" per un task ricorrente (item 36): oggi l'unico
// modo di far ripartire la ricorrenza era completarlo — anche quando
// non l'hai fatto per davvero. Questo lo sostituisce con una copia
// nuova (stessa fascia, non completata) SENZA segnarlo fatto: niente
// finisce nel registro come "task_completed" (le statistiche di Review
// restano oneste), e il task di oggi non resta bloccato "in ritardo"
// per sempre. Solo per task ricorrenti — su uno normale non ha senso
// (si toglierebbe e basta, che è già la cancellazione che c'è).
export async function POST(request, { params }) {
  try {

    const { id } = await params;
    let regenerated = null;

    await updateState((state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return state;
      const original = state.tasks[idx];
      if (!original.recurrence || original.completedAt) return state;

      regenerated = {
        ...original,
        id: crypto.randomUUID(),
        completedAt: null,
        createdAt: new Date().toISOString(),
        position: original.position,
      };
      const tasks = state.tasks.filter((t) => t.id !== id).concat(regenerated);
      return { ...state, tasks };
    });

    if (!regenerated) return NextResponse.json({ error: "non trovato, non ricorrente, o già chiuso" }, { status: 400 });
    return NextResponse.json(regenerated);

  } catch (error) {
    console.error("POST /api/tasks/[id]/skip fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
