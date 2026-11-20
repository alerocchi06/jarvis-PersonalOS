import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { upsertContattiMessaggi } from "@/lib/store";
import { validaStats } from "@/lib/messaggiMac";

export const dynamic = "force-dynamic";

// Il programma sul Mac manda, per ogni numero, l'ultimo scambio e i conti dell'ultimo mese: { contatti: [...] }.
// Niente testo: ciò che non ha la forma di lib/messaggiMac.js (validaStats) viene scartato qui.
export async function POST(request) {
  if (!macAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const contatti = validaStats(body);
  try {
    const n = await upsertContattiMessaggi(contatti);
    return NextResponse.json({ ok: true, contatti: n });
  } catch (error) {
    console.error("mac/messaggi fallita:", error);
    return NextResponse.json({ error: "errore interno" }, { status: 500 });
  }
}
