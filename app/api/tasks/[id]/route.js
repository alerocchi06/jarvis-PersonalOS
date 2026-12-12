import { NextResponse } from "next/server";
import { deleteTaskById, updateState } from "@/lib/store";
import { tagsDopoSpostamento } from "@/lib/rimanda";
import { getTodayKey } from "@/lib/date";

const EDITABLE_FIELDS = ["title", "note", "fascia", "temperatura", "persona", "tags", "periodo", "progetto", "recurrence"];

// Modifica di un elemento dal pannello del CRM (Parte 5.4). Il pannello
// traccia l'elemento tramite questo id, mai tramite la posizione in lista.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });

    let updated = null;
    await updateState((state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return state;
      const current = state.tasks[idx];
      const patch = {};
      for (const key of EDITABLE_FIELDS) {
        if (key in body) patch[key] = body[key];
      }

      // Cambio fascia dal pannello (non dal drag, che ha già la sua rotta di
      // riordino): l'elemento entra in fondo alla fascia di destinazione.
      if (patch.fascia && patch.fascia !== current.fascia) {
        const inTarget = state.tasks.filter((t) => t.fascia === patch.fascia && !t.completedAt);
        patch.position = inTarget.length ? Math.max(...inTarget.map((t) => t.position)) + 1 : 0;
      }

      // un task rimandato a un giorno e poi spostato a mano non deve tornare indietro da solo
      if (patch.fascia && !("tags" in body)) {
        const tags = tagsDopoSpostamento(current, patch.fascia, getTodayKey());
        if (tags !== current.tags) patch.tags = tags;
      }

      updated = { ...current, ...patch };
      return { ...state, tasks: state.tasks.map((t, i) => (i === idx ? updated : t)) };
    });

    if (!updated) return NextResponse.json({ error: "non trovato" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/tasks/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await deleteTaskById(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/tasks/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
