import { NextResponse } from "next/server";
import { validaRegola, riempi } from "@/lib/automazioni";
import { eseguiAzioneSingola } from "@/lib/automazioniEsegui";

export const dynamic = "force-dynamic";

// Prova subito dal vivo una regola "se… allora…" (dietro login, chiamato dal tasto "Prova ora" in CardAutomazioni).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const v = validaRegola(body?.regola);
  if (!v.ok) return NextResponse.json({ error: v.errore }, { status: 400 });
  const r = v.regola;
  const esempio = {
    tipo: r.quando,
    testo: "Prova regola",
    mittente: "Università",
    importo: 65,
    categoria: "Altro",
    valore: r.quando === "sonno" ? 5.5 : 80,
    progetto: "Jarvis",
  };
  try {
    const res = await eseguiAzioneSingola(
      {
        regolaId: r.id,
        nome: r.nome,
        azione: r.allora.azione,
        ...(r.allora.bot ? { bot: r.allora.bot } : {}),
        testo: riempi(r.allora.testo, esempio),
      },
      { tipoEvento: r.quando },
    );
    if (!res.fatto) return NextResponse.json({ ok: false, error: res.motivo || "Non eseguita" }, { status: 400 });
    return NextResponse.json({ ok: true, esito: res.esito });
  } catch (error) {
    console.error("POST /api/automazioni/prova fallita:", error?.message || error);
    return NextResponse.json({ error: "Prova non riuscita." }, { status: 500 });
  }
}
