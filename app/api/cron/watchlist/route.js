import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readTicketWatchlist, writeTicketWatchlistState, readProfile } from "@/lib/store";
import { checkWatchlistItem, normalizeWatchState } from "@/lib/ticketWatch";
import { sendPush } from "@/lib/push";

export const maxDuration = 60;

// Il controllo di "Incarichi → tieni d'occhio" — su Jarvis vive dentro lo
// stesso cron degli avvisi biglietti via Gmail (funzione non presente qui,
// vedi CLAUDE.md), ma è indipendente da quello: gira una volta al giorno
// anche senza nessun collegamento email, per qualunque interesse l'utente
// abbia scritto (un prezzo, una prevendita, una disponibilità). Stessa
// protezione via CRON_SECRET del riepilogo mattutino, stesso motivo (un
// cron non ha un cookie di sessione).
export async function GET(request) {
  if (!process.env.CRON_SECRET) {
    console.error("tieni d'occhio: CRON_SECRET non impostata, rifiuto per sicurezza");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  try {
    const { items, state } = await readTicketWatchlist();
    if (request.nextUrl?.searchParams?.get("prova") === "1") {
      return NextResponse.json({ ok: true, prova: true, scritto: false, items, checked: 0 });
    }
    if (items.length === 0) return NextResponse.json({ ok: true, checked: 0 });

    // La squadra del cuore (scheda Sport) decide quali biglietti cercare
    // per una partita: normali in casa, settore ospiti in trasferta.
    const favoriteTeam = await readProfile({ light: true }).then((p) => p.favoriteTeam || null).catch(() => null);

    const nextState = { ...state };
    const pronti = [];
    let changed = false;
    for (const item of items) {
      try {
        const known = normalizeWatchState(state[item]);
        const result = await checkWatchlistItem(item, known, { favoriteTeam });
        if (!result) continue;
        if (result.alert) {
          pronti.push({ item, known, result });
        } else {
          nextState[item] = { summary: result.summary, alerts: known.alerts.slice(-10) };
          changed = true;
        }
      } catch (error) {
        console.error(`controllo "${item}" fallito, riprovo al prossimo giro:`, error);
      }
    }
    if (pronti.length > 0) {
      const singolo = pronti.length === 1;
      const title = singolo ? `🎟️ ${pronti[0].item}` : `🎟️ ${pronti.length} novità dalla lista d'attesa`;
      const body = singolo
        ? (pronti[0].result.sourceUrl ? `${pronti[0].result.alert}\n\nFonte: ${pronti[0].result.sourceUrl}` : pronti[0].result.alert)
        : pronti.map(({ item, result }) =>
            `• *${item}* — ${result.alert}${result.sourceUrl ? `\n  🔗 ${result.sourceUrl}` : ""}`
          ).join("\n\n");
      await sendPush({ title, body, url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=settings`, tag: "watchlist" });
      const nowIso = new Date().toISOString();
      for (const { item, known, result } of pronti) {
        const alerts = [...known.alerts, { text: result.alert, key: result.alertKey || "", at: nowIso, sourceUrl: result.sourceUrl || null }];
        nextState[item] = { summary: result.summary, alerts: alerts.slice(-10) };
      }
      changed = true;
    }
    if (changed) await writeTicketWatchlistState(nextState);
    return NextResponse.json({ ok: true, checked: items.length });
  } catch (error) {
    console.error("tieni d'occhio: giro fallito:", error);
    return NextResponse.json({ error: error.message || "giro fallito" }, { status: 500 });
  }
}
