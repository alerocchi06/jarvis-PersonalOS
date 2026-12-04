import { NextResponse } from "next/server";
import { salvaPiano } from "@/lib/importaPianoServer";

// Salva le voci che l'utente ha tenuto nell'anteprima dell'import (lezioni → orario, esami → Università, eventi → calendario).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "niente da salvare" }, { status: 400 });
  try {
    const esito = await salvaPiano(body);
    return NextResponse.json(esito, { status: esito.ok ? 200 : 400 });
  } catch (error) {
    console.error("POST /api/importa-piano/salva fallita:", error?.message || error);
    return NextResponse.json({ error: "salvataggio non riuscito" }, { status: 500 });
  }
}
