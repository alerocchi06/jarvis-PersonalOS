import { NextResponse } from "next/server";
import { updateState, applyNetWorthDelta, readExpenseById, updateExpenseById, deleteExpenseById } from "@/lib/store";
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

    const before = await readExpenseById(id);
    if (!before) return NextResponse.json({ error: "non trovata" }, { status: 404 });

    const patch = {};
    for (const key of EDITABLE) if (key in body) patch[key] = body[key];
    if ("amount" in patch && patch.amount != null) patch.amount = Number(patch.amount);
    const updated = await updateExpenseById(id, patch);
    if (!updated) return NextResponse.json({ error: "non trovata" }, { status: 404 });

    // Il patrimonio segue la spesa: se cambia l'importo o il segno, si aggiusta della sola differenza.
    if (updated.affectsNetWorth !== false && (("amount" in patch && updated.amount !== before.amount) || ("kind" in patch && updated.kind !== before.kind))) {
      const delta = signedAmount(updated) - signedAmount(before);
      if (delta !== 0) {
        const label = updated.kind === "entrata" ? `Correzione entrata: ${updated.description}` : `Correzione spesa: ${updated.description}`;
        await updateState((state) => applyNetWorthDelta(state, delta, label, "manuale"));
      }
    }

    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("PATCH /api/expenses/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const expense = await deleteExpenseById(id);
    // Cancellare una spesa restituisce al patrimonio quanto le era stato tolto (anche se più vecchia di 365 giorni).
    if (expense?.amount != null && expense.affectsNetWorth !== false) {
      const label = expense.kind === "entrata" ? `Entrata rimossa: ${expense.description}` : `Spesa rimossa: ${expense.description}`;
      await updateState((state) => applyNetWorthDelta(state, -signedAmount(expense), label, "manuale"));
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/expenses/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
