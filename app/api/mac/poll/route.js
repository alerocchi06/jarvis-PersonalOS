import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { claimNextMacCommand } from "@/lib/store";
import { validateMacCommand } from "@/lib/macCommands";
import { decodificaRichiestaBot } from "@/lib/mausbotPonte";

export const dynamic = "force-dynamic";

// Il programma sul Mac chiede "c'è qualcosa per me?" ogni pochi secondi.
// Risponde con al massimo UN comando, già ricontrollato contro la lista
// chiusa (lib/macCommands.js): quello che non la rispetta non esce mai da qui.
export async function POST(request) {
  if (!macAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  try {
    const next = await claimNextMacCommand();
    if (!next) return NextResponse.json({ comando: null });
    if (next.comando === "mausbot") {
      const req = decodificaRichiestaBot(next.argomento);
      if (!req) return NextResponse.json({ comando: null });
      return NextResponse.json({ comando: { id: next.id, comando: "mausbot", ...req } });
    }
    const valid = validateMacCommand(next);
    if (!valid) return NextResponse.json({ comando: null });
    return NextResponse.json({ comando: { id: next.id, ...valid } });
  } catch (error) {
    console.error("mac/poll fallita:", error);
    return NextResponse.json({ comando: null });
  }
}
