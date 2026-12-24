import { NextResponse } from "next/server";
import { readTasksByIds, updateTaskById } from "@/lib/store";
import { tagsDopoSpostamento } from "@/lib/rimanda";
import { getTodayKey } from "@/lib/date";

// Il client manda l'elenco ordinato completo della fascia di destinazione
// dopo il rilascio della carta (Parte 5.4): qui si riscrivono solo le righe
// davvero cambiate su `tasks`, senza leggere le altre 9 tabelle di updateState().
export async function PATCH(request) {
  try {
    const body = await request.json().catch(() => null);
    const fascia = typeof body?.fascia === "string" ? body.fascia : null;
    const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : null;

    if (!fascia || !orderedIds) {
      return NextResponse.json({ error: "servono fascia e orderedIds" }, { status: 400 });
    }

    const positionById = new Map(orderedIds.map((id, i) => [id, i]));
    const tasks = await readTasksByIds(orderedIds);
    const oggi = getTodayKey();
    const aggiornamenti = [];
    for (const t of tasks) {
      if (!positionById.has(t.id)) continue;
      const position = positionById.get(t.id);
      const tags = tagsDopoSpostamento(t, fascia, oggi);
      if (t.fascia === fascia && t.position === position && tags === t.tags) continue;
      aggiornamenti.push(updateTaskById(t.id, { fascia, position, tags }));
    }
    if (aggiornamenti.length) await Promise.all(aggiornamenti);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/tasks/reorder fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
