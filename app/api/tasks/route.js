import { NextResponse } from "next/server";
import { readTasksForList, addTask } from "@/lib/store";

// GET legge da qui (Session 5.1). Le scritture vere e proprie (spostare,
// completare, modificare) arrivano con la scheda CRM (5.4); POST qui è solo
// la creazione rapida senza modello — usata da "La tua giornata" per un
// to-do (anche ricorrente) senza passare dalla cattura testuale, stesso
// principio di /api/appointments.
export async function GET() {
  const tasks = await readTasksForList();
  return NextResponse.json(tasks);
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const recurrence = ["daily", "weekly", "monthly"].includes(body?.recurrence) ? body.recurrence : null;
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!title) {
    return NextResponse.json({ error: "serve un titolo" }, { status: 400 });
  }

  const task = {
    id: crypto.randomUUID(),
    title,
    note,
    fascia: "oggi",
    recurrence,
    createdAt: new Date().toISOString(),
  };

  await addTask(task);

  return NextResponse.json({ task });
}
