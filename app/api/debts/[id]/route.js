import { NextResponse } from "next/server";
import { deleteDebt } from "@/lib/store";

export async function DELETE(request, { params }) {
  try {

    const { id } = await params;
    const removed = await deleteDebt(id);
    if (!removed) {
      return NextResponse.json({ error: "si può eliminare solo un conto pareggiato" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });

  } catch (error) {
    console.error("DELETE /api/debts/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
