import { NextResponse } from "next/server";
import { sincronizzaOrario, orarioConfigurato } from "@/lib/orarioUniversitaServer";

export const maxDuration = 30;

// Dietro il login: scarica da l'università le lezioni dei prossimi 14 giorni e ne ricava l'orario settimanale (Università). Non è una chiamata al modello.
// Senza UNIVERSITA_USERNAME e UNIVERSITA_PASSWORD su Vercel risponde subito "collegata: false". La password non esce mai dal server né finisce nei log.
export async function POST() {
  if (!orarioConfigurato()) return NextResponse.json({ ok: true, collegata: false });
  try {
    return NextResponse.json(await sincronizzaOrario());
  } catch (error) {
    console.error("POST /api/orario-universita/sync fallita:", error?.message || error);
    return NextResponse.json({ ok: false, collegata: true, error: "sincronizzazione non riuscita" }, { status: 502 });
  }
}
