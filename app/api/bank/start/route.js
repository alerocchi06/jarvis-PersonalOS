import { NextResponse } from "next/server";
import { bankConfigured, startBankAuthorization } from "@/lib/bank";

// Parte la richiesta di consenso alla banca: restituisce l'indirizzo dove
// mandare la persona a confermare (nell'app della banca o sul suo sito).
export async function POST() {
  if (!bankConfigured()) return NextResponse.json({ error: "il collegamento alla banca non è ancora configurato" }, { status: 503 });
  try {
    const url = await startBankAuthorization();
    return NextResponse.json({ url });
  } catch (error) {
    console.error("POST /api/bank/start fallita:", error);
    return NextResponse.json({ error: error.message || "non sono riuscito a contattare la banca" }, { status: 502 });
  }
}
