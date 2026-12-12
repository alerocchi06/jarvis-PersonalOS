import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { finishMacCommand, updateState } from "@/lib/store";
import { decodificaRichiestaBot } from "@/lib/mausbotPonte";
import { notifica } from "@/lib/notifica";

export const dynamic = "force-dynamic";

// Il programma sul Mac racconta com'è andata: { id, ok, esito }.
export async function POST(request) {
  if (!macAllowed(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id) return NextResponse.json({ error: "id mancante" }, { status: 400 });
  try {
    const done = await finishMacCommand(body.id, { ok: body.ok === true, esito: body.esito });
    if (done?.comando === "mausbot") {
      const req = decodificaRichiestaBot(done.argomento);
      const nomeBot = req?.bot || "Bot Mac";
      const testo = String(body.esito || "").trim() || (body.ok ? "Fatto." : "Non sono riuscito a completarlo.");
      await updateState((st) => {
        const uni = st.profile.university || {};
        const prev = uni.mausbotStato || {};
        return {
          ...st,
          profile: {
            ...st.profile,
            university: {
              ...uni,
              mausbotStato: { ...prev, occupato: null, aggiornatoAt: new Date().toISOString() },
            },
          },
        };
      }).catch(() => {});
      await notifica({
        tipo: "incarico",
        titolo: `🤖 ${nomeBot}`,
        testo,
        breve: `${nomeBot}: ${testo.slice(0, 80)}`,
      }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("mac/esito fallita:", error);
    return NextResponse.json({ error: "errore interno" }, { status: 500 });
  }
}
