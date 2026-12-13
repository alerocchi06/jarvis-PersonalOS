import { NextResponse } from "next/server";
import { macAllowed } from "@/lib/macAuth";
import { finishMacCommand, saveMausbotStato, updateTrips } from "@/lib/store";
import { decodificaRichiestaBot } from "@/lib/mausbotPonte";
import { notifica } from "@/lib/notifica";
import {
  estraiIdVoloDaPrompt,
  leggiEsitoRicercaVolo,
  applicaEsitoRicercaVolo,
  aggiornaVoloNeiViaggi,
  calcolaCheckin,
} from "@/lib/voli";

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
      await saveMausbotStato({ occupato: null, aggiornatoAt: new Date().toISOString() }).catch(() => {});

      // Se era una ricerca automatica per un volo ([VOLO:<id>]), aggiorniamo la scheda del volo
      // invece di inviare JSON grezzo all'utente; se Ivy non ha trovato nulla, restiamo zitti
      // (scatterà il paracadute cloud entro 24h dalla partenza).
      const voloId = estraiIdVoloDaPrompt(req?.testo);
      if (voloId) {
        const esitoVolo = body.ok === true ? leggiEsitoRicercaVolo(testo) : null;
        let aggiornato = null;
        await updateTrips((correnti) => {
          const r = aggiornaVoloNeiViaggi(correnti, voloId, (v) =>
            applicaEsitoRicercaVolo(v, esitoVolo, { fonte: "mac-ivy", adesso: new Date().toISOString() })
          );
          aggiornato = r.aggiornato;
          return r.trips;
        }).catch((err) => console.error("mac/esito: aggiornamento volo fallito:", err?.message || err));

        if (esitoVolo && aggiornato) {
          const calc = calcolaCheckin(aggiornato);
          const nomeVolo = [aggiornato.compagnia, aggiornato.numeroVolo].filter(Boolean).join(" ") || "Volo";
          const parti = [
            aggiornato.terminal ? `🚪 ${aggiornato.terminal}` : null,
            calc.spiegazione ? `ℹ️ ${calc.spiegazione}` : null,
            aggiornato.note ? `📝 ${aggiornato.note}` : null,
          ].filter(Boolean);
          await notifica({
            tipo: "biglietto",
            titolo: `✈️ ${nomeBot} ha aggiornato ${nomeVolo}`,
            testo: parti.join("\n") || "Informazioni volo aggiornate in Viaggi.",
            breve: `${nomeBot} ha trovato le info per ${nomeVolo}${aggiornato.terminal ? ` (${aggiornato.terminal})` : ""}`,
            rif: voloId,
          }).catch(() => {});
        }
        return NextResponse.json({ ok: true, voloAggiornato: Boolean(esitoVolo && aggiornato) });
      }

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
