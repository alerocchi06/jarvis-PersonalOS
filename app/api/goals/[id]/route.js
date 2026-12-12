import { NextResponse } from "next/server";
import { deleteGoalById, readGoals, updateState } from "@/lib/store";

const SECTIONS = ["week", "month"];

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });

    const updated = await updateState((state) => {
      const goals = { ...state.goals };
      for (const section of SECTIONS) {
        const idx = goals[section].findIndex((g) => g.id === id);
        if (idx !== -1) {
          const patch = {};
          if ("done" in body) patch.done = Boolean(body.done);
          if ("text" in body && typeof body.text === "string") patch.text = body.text.trim().slice(0, 500);
          if ("progress" in body && (body.progress == null || Number.isFinite(Number(body.progress)))) {
            patch.progress = body.progress == null ? null : Number(body.progress);
          }
          goals[section] = goals[section].map((g, i) => (i === idx ? { ...g, ...patch } : g));
          break;
        }
      }
      return { ...state, goals };
    });

    return NextResponse.json(updated.goals);
  } catch (error) {
    console.error("PATCH /api/goals/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await deleteGoalById(id);
    return NextResponse.json(await readGoals());
  } catch (error) {
    console.error("DELETE /api/goals/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
