import { NextResponse } from "next/server";
import { readGoals, readFinanceSnapshots, addGoal } from "@/lib/store";

const SECTIONS = ["week", "month"];

export async function GET() {
  try {
    const goals = await readGoals();
    return NextResponse.json(goals);
  } catch (error) {
    console.error("GET /api/goals fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

// Gli obiettivi non si azzerano mai da soli: nessun aggancio a una data,
// nessuna logica legata al cambio di settimana o di mese (Parte 5.7). Un
// obiettivo può però diventare "di risparmio" — invece di uno spunta
// manuale, segue da solo il Polso finanziario: targetAmount è quanto
// vuoi mettere da parte, startNetWorth è il patrimonio di oggi, il
// progresso è la differenza tra i due, mai negativo.
export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const section = SECTIONS.includes(body?.section) ? body.section : null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const targetAmount = Number(body?.targetAmount);
    const isSavingsGoal = Number.isFinite(targetAmount) && targetAmount > 0;

    if (!section || !text) {
      return NextResponse.json({ error: "servono section e text" }, { status: 400 });
    }

    let startNetWorth = null;
    if (isSavingsGoal) {
      const latest = (await readFinanceSnapshots({ limit: 1, withCategories: 0 })).pop();
      if (!latest) {
        return NextResponse.json({ error: "serve almeno un'istantanea del patrimonio in Finanze prima di collegare un obiettivo" }, { status: 400 });
      }
      startNetWorth = latest.netWorth;
    }

    await addGoal({
      id: crypto.randomUUID(),
      section,
      text,
      done: false,
      targetAmount: isSavingsGoal ? targetAmount : null,
      startNetWorth: isSavingsGoal ? startNetWorth : null,
    });

    return NextResponse.json(await readGoals());
  } catch (error) {
    console.error("POST /api/goals fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
