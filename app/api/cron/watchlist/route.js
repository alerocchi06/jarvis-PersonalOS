import { NextResponse } from "next/server";
import { readTicketWatchlist, writeTicketWatchlistState, readProfile } from "@/lib/store";
import { checkWatchlistItem, normalizeWatchState } from "@/lib/ticketWatch";
import { sendPush } from "@/lib/push";

// Il controllo di "Incarichi → tieni d'occhio" — su Jarvis vive dentro lo
// stesso cron degli avvisi biglietti via Gmail (funzione non presente qui,
// vedi CLAUDE.md), ma è indipendente da quello: gira una volta al giorno
// anche senza nessun collegamento email, per qualunque interesse l'utente
// abbia scritto (un prezzo, una prevendita, una disponibilità). Stessa
// protezione via CRON_SECRET del riepilogo mattutino, stesso motivo (un
// cron non ha un cookie di sessione).
export async function GET(request) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET) {
    console.error("tieni d'occhio: CRON_SECRET non impostata, rifiuto per sicurezza");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  try {
    const { items, state } = await readTicketWatchlist();
    if (items.length === 0) return NextResponse.json({ ok: true, checked: 0 });

    // La squadra del cuore (scheda Sport) decide quali biglietti cercare
    // per una partita: normali in casa, settore ospiti in trasferta.
    const favoriteTeam = await readProfile({ light: true }).then((p) => p.favoriteTeam || null).catch(() => null);

    const nextState = { ...state };
    let changed = false;
    for (const item of items) {
      try {
        const known = normalizeWatchState(state[item]);
        const result = await checkWatchlistItem(item, known, { favoriteTeam });
        if (!result) continue;
        const alerts = [...known.alerts];
        if (result.alert) {
          // La fonte in fondo al corpo della notifica, non nell'url (quello
          // porta dentro l'app, a Impostazioni) — un dettaglio che l'utente
          // deve poter controllare da solo, non un secondo salto separato.
          const body = result.sourceUrl ? `${result.alert}\n\nFonte: ${result.sourceUrl}` : result.alert;
          await sendPush({ title: `🎟️ ${item}`, body, url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=settings`, tag: "watchlist" });
          // Ricordato SOLO a notifica partita: se l'invio fallisce, il
          // prossimo giro ci riprova invece di crederlo già mandato.
          alerts.push({ text: result.alert, key: result.alertKey || "", at: new Date().toISOString(), sourceUrl: result.sourceUrl || null });
        }
        // Gli ultimi dieci bastano a riconoscere una ripetizione; oltre è
        // solo peso nel profilo.
        nextState[item] = { summary: result.summary, alerts: alerts.slice(-10) };
        changed = true;
      } catch (error) {
        console.error(`controllo "${item}" fallito, riprovo al prossimo giro:`, error);
      }
    }
    if (changed) await writeTicketWatchlistState(nextState);
    return NextResponse.json({ ok: true, checked: items.length });
  } catch (error) {
    console.error("tieni d'occhio: giro fallito:", error);
    return NextResponse.json({ error: error.message || "giro fallito" }, { status: 500 });
  }
}
