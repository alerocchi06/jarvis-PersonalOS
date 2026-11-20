import { NextResponse, after } from "next/server";
import { readDebts, applyDebtIncrement } from "@/lib/store";
import { syncDebtToPeer } from "@/lib/link";

// Un saldo per persona, con segno: positivo = mi deve, negativo = devo io.
// Non ci sono due stati "debito" / "credito" da tenere sincronizzati — è lo
// stesso numero. Aggiungere un credito più grande di un debito esistente
// fa passare il saldo da negativo a positivo da solo: niente da gestire a mano.

export async function GET() {
  const debts = (await readDebts()).sort((a, b) => a.persona.localeCompare(b.persona, "it"));
  return NextResponse.json(debts);
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const persona = typeof body?.persona === "string" ? body.persona.trim() : "";
  const importo = Number(body?.importo);
  const tipo = body?.tipo === "debito" ? "debito" : "credito";
  const descrizione = typeof body?.descrizione === "string" ? body.descrizione.trim() : "";

  if (!persona || !Number.isFinite(importo) || importo <= 0) {
    return NextResponse.json({ error: "servono una persona e un importo positivo" }, { status: 400 });
  }

  const delta = tipo === "credito" ? importo : -importo;
  const { debtId, saldoDopo } = await applyDebtIncrement({ persona, delta, testo: descrizione || null, via: "manuale" });
  // Con after(), non un await diretto: su un runtime serverless una
  // promise lasciata andare per conto suo (senza after) rischia di essere
  // interrotta a metà non appena la risposta parte — after() tiene viva
  // la funzione fino alla fine del tentativo, ma senza far aspettare chi
  // ha inserito il debito il giro di rete verso il collegato.
  after(() => syncDebtToPeer({ persona, delta, testo: descrizione || null }).catch(() => {}));

  return NextResponse.json({ id: debtId, persona, saldo: saldoDopo, updatedAt: new Date().toISOString() });
}
