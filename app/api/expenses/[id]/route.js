import { NextResponse } from "next/server";
import { updateState, applyNetWorthDelta } from "@/lib/store";
import { haFunzione } from "@/lib/app";

// "kind" (spesa o entrata) si può cambiare solo dove le entrate sono attive (lib/app.js).
const EDITABLE = ["description", "amount", "createdAt", "warrantyUntil", ...(haFunzione("entrate") ? ["kind"] : [])];

// Quanto quella riga vale per il patrimonio, col segno giusto — un'uscita lo assottiglia (negativo), un'entrata lo aumenta.
function signedAmount(expense) {
  if (expense?.amount == null) return 0;
  return expense.kind === "entrata" ? expense.amount : -expense.amount;
}

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
    // Stessa validazione del POST — questa PATCH copiava i campi dal corpo
    // così com'erano: un importo non numerico finiva sommato ai totali come
    // concatenazione di stringhe, una data non analizzabile faceva fallire
    // con un 500 la prossima lettura (createdAt.slice(0,10) in computeTotals).
    if ("amount" in body && !(body.amount == null || (Number.isFinite(Number(body.amount)) && Number(body.amount) >= 0))) {
      return NextResponse.json({ error: "importo non valido" }, { status: 400 });
    }
    if (haFunzione("entrate") && "kind" in body && !["uscita", "entrata"].includes(body.kind)) {
      return NextResponse.json({ error: "tipo non valido" }, { status: 400 });
    }
    if ("createdAt" in body && (typeof body.createdAt !== "string" || Number.isNaN(new Date(body.createdAt).getTime()))) {
      return NextResponse.json({ error: "data non valida" }, { status: 400 });
    }

    let updated = null;
    await updateState((state) => {
      const idx = (state.expenses || []).findIndex((e) => e.id === id);
      if (idx === -1) return state;
      const before = state.expenses[idx];
      const patch = {};
      for (const key of EDITABLE) if (key in body) patch[key] = body[key];
      if ("amount" in patch && patch.amount != null) patch.amount = Number(patch.amount);
      updated = { ...before, ...patch };

      let next = { ...state, expenses: state.expenses.map((e, i) => (i === idx ? updated : e)) };

      // Il patrimonio segue la spesa: se cambia l'importo (tipicamente per
      // correggere una stima non riconosciuta), si aggiusta della sola
      // differenza — non si riapplica l'intero importo da capo. Una spesa
      // segnata "solo resoconto" (affectsNetWorth: false) non l'ha mai
      // toccato, quindi non lo tocca nemmeno ora.
      if (updated.affectsNetWorth !== false && (("amount" in patch && updated.amount !== before.amount) || ("kind" in patch && updated.kind !== before.kind))) {
        const delta = signedAmount(updated) - signedAmount(before);
        if (delta !== 0) {
          const label = updated.kind === "entrata" ? `Correzione entrata: ${updated.description}` : `Correzione spesa: ${updated.description}`;
          next = applyNetWorthDelta(next, delta, label, "manuale");
        }
      }

      return next;
    });

    if (!updated) return NextResponse.json({ error: "non trovata" }, { status: 404 });
    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("PATCH /api/expenses/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await updateState((state) => {
      const expense = (state.expenses || []).find((e) => e.id === id);
      let next = { ...state, expenses: (state.expenses || []).filter((e) => e.id !== id) };
      // Cancellare una spesa restituisce al patrimonio quanto le era stato
      // tolto — a meno che non fosse "solo resoconto", che il patrimonio non
      // l'ha mai visto.
      if (expense?.amount != null && expense.affectsNetWorth !== false) {
        const label = expense.kind === "entrata" ? `Entrata rimossa: ${expense.description}` : `Spesa rimossa: ${expense.description}`;
        next = applyNetWorthDelta(next, -signedAmount(expense), label, "manuale");
      }
      return next;
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/expenses/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
