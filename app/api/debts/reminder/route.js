import { NextResponse } from "next/server";
import { composeDebtReminder } from "@/lib/mailer";

// Solo una bozza — niente contatti di terzi, niente invio. L'utente copia
// il testo e lo manda lui stesso dove preferisce.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const persona = typeof body?.persona === "string" ? body.persona.trim() : "";
  const saldo = Number(body?.saldo);

  if (!persona || !Number.isFinite(saldo) || saldo === 0) {
    return NextResponse.json({ error: "servono una persona e un saldo diverso da zero" }, { status: 400 });
  }

  const messaggio = await composeDebtReminder(persona, saldo);
  if (!messaggio) {
    return NextResponse.json({ error: "non sono riuscito a scrivere un promemoria — riprova" }, { status: 502 });
  }

  return NextResponse.json({ messaggio });
}
