import { NextResponse } from "next/server";
import { readDebtMovements } from "@/lib/store";

// Lo storico dei movimenti di una persona — usato quando si apre una riga
// nella scheda Debiti/Crediti per vedere ogni modifica che ha portato al
// saldo attuale, non solo il totale.
export async function GET(request) {
  try {

    const persona = new URL(request.url).searchParams.get("persona")?.trim();
    if (!persona) {
      return NextResponse.json({ error: "serve il parametro persona" }, { status: 400 });
    }
    const movements = await readDebtMovements(persona);
    return NextResponse.json(movements);

  } catch (error) {
    console.error("GET /api/debts/movements fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
