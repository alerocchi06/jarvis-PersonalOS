import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import {
  readTicketAlertsConfig,
  recordTicketAlertsCheck,
  readAppointmentsLight,
  addAppointment,
  addAppointmentDocument,
  createTicketDelivery,
  readPendingTicketDeliveries,
  markTicketDelivered,
  readTicketWatchlist,
  writeTicketWatchlistState,
  readProfile,
  readAltreCaselle,
} from "@/lib/store";
import * as gmail from "@/lib/gmail";
import * as liberoMail from "@/lib/liberoMail";
import { haFunzione } from "@/lib/app";
import { extractEventFromEmail } from "@/lib/ticketExtraction";
import { checkWatchlistItem, normalizeWatchState } from "@/lib/ticketWatch";
import { getCalendarEvents } from "@/lib/calendar";
import { sendPush } from "@/lib/push";
import { notifica } from "@/lib/notifica";
import { getTodayKey } from "@/lib/date";
import { isoDaRoma } from "@/lib/importaPiano";
import { salvaVoliEAccodaRicerca } from "@/lib/voliRicerca";

export const maxDuration = 60;

// Normalizza per il confronto — stesso principio di lib/pantry.js
// (normalizeItemName), qui per titoli invece che alimenti.
function normalizeTitle(s) {
  return (s || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

// Nessun collegamento certo tra un nome estratto da una mail ("Concerto
// Artista Esempio Milano") e il titolo di un evento già sul calendario ("Artista Esempio @
// San Siro") — qui si accetta un confronto approssimato: stessa data E
// almeno una parola "significativa" (4+ lettere) in comune, o uno dei due
// titoli contenuto nell'altro. Impreciso quanto ogni corrispondenza per
// nome, ma molto meglio di duplicare un evento che esiste già.
function looksLikeSameEvent(nameA, nameB) {
  const a = normalizeTitle(nameA);
  const b = normalizeTitle(nameB);
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const wordsA = new Set(a.split(" ").filter((w) => w.length >= 4));
  const wordsB = b.split(" ").filter((w) => w.length >= 4);
  return wordsB.some((w) => wordsA.has(w));
}

// Cerca prima tra gli appuntamenti propri di Jarvis (dove si può davvero
// allegare un documento) e solo poi tra quelli di un calendario esterno
// (iCal) — un match esterno non può ricevere un allegato (nessun permesso
// di scrittura là), ma serve comunque a evitare di creare un doppione.
// il giorno di un istante nel fuso di Roma (un evento di tutto il giorno salvato come 00:00 di Roma è 23:00 UTC del giorno prima:
// confrontare start.slice(0, 10) lo dava per un altro giorno e il doppione non si riconosceva)
function giornoRoma(iso) {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? null : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(t));
}

function findMatchingAppointment(eventName, eventDate, ownAppointments, externalEvents) {
  for (const appt of ownAppointments) {
    if (giornoRoma(appt.start) === eventDate && looksLikeSameEvent(eventName, appt.title)) {
      return { kind: "own", appointment: appt };
    }
  }
  for (const ev of externalEvents) {
    if (giornoRoma(ev.start) === eventDate && looksLikeSameEvent(eventName, ev.title)) {
      return { kind: "external", event: ev };
    }
  }
  return null;
}

// "mail" è la fonte (Gmail via OAuth, o Libero Mail via IMAP dove la funzione è attiva); mailArgs i suoi argomenti di accesso.
async function importNewTickets(config, mail = gmail, mailArgs = { refreshToken: config.refreshToken }) {
  const now = new Date();
  const sinceDate = config.lastCheckedAt || new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const candidates = await mail.findTicketEmails({ ...mailArgs, query: config.query, sinceDate });
  if (candidates.length === 0) return;
  const daControllare = [];   // le mail che nessuna AI è riuscita a leggere: una notifica sola alla fine

  const [ownAppointments, icalResult] = await Promise.all([
    readAppointmentsLight(),
    getCalendarEvents().catch(() => ({ events: [] })),
  ]);
  const externalEvents = icalResult.events || [];

  for (const email of candidates) {
    try {
      const { bodyText, attachments } = await mail.getMessageContent({ ...mailArgs, messageId: email.id });
      const letta = await extractEventFromEmail({ subject: email.subject, from: email.from, bodyText });
      // Non è un biglietto (letta bene, risposta "no"): niente da fare, niente da dire.
      if (letta && !letta.evento) continue;
      // Nessuna AI è riuscita a leggerla: va controllata a mano, ma in UNA notifica sola alla fine del giro (4 dic 2026:
      // prima partiva un avviso per ogni mail, troncato a "te la giro così:" senza dire quale).
      if (!letta) { daControllare.push(email); continue; }
      const extracted = letta.evento;

      // Il PDF/immagine vero, se c'è — solo per candidati già confermati:
      // scaricare un allegato costa una chiamata Gmail in più, non ha
      // senso farlo per email che poi risultano non essere biglietti.
      let document = null;
      const attachment = attachments.find((a) => a.mimeType === "application/pdf" || a.mimeType.startsWith("image/"));
      if (attachment) {
        try {
          const dataBase64 = await mail.getAttachmentData({ ...mailArgs, messageId: email.id, attachmentId: attachment.attachmentId });
          document = { id: crypto.randomUUID(), name: attachment.filename, mimeType: attachment.mimeType, dataBase64, uploadedAt: now.toISOString() };
        } catch (error) {
          console.error("avvisi biglietti: lettura allegato fallita, continuo senza:", error);
        }
      }

      const match = findMatchingAppointment(extracted.eventName, extracted.eventDate, ownAppointments, externalEvents);

      if (match?.kind === "own" || !match) {
        // Un appuntamento proprio di Jarvis (trovato o appena creato) con
        // un documento allegato viene già mandato il giorno stesso dal
        // riepilogo mattutino (vedi il giro "documentsSent" in
        // app/api/cron/morning-briefing) — niente da mettere in coda qui,
        // altrimenti il biglietto arriverebbe due volte.
        const appointmentId = match?.kind === "own"
          ? match.appointment.id
          : await (async () => {
              // Nessun evento corrispondente da nessuna parte — SOLO qui si
              // crea un impegno nuovo, ed è per questo che l'estrazione
              // sopra è severa sulla data (mai un evento a caso da
              // un'email ambigua, richiesto esplicitamente dall'utente:
              // "evitiamo che prenda cose strane a caso dalla mail").
              const newAppointment = {
                id: crypto.randomUUID(),
                title: extracted.eventName + (extracted.venue ? ` — ${extracted.venue}` : ""),
                // ora di Roma → istante vero (dic 2026): prima la stringa senza fuso finiva salvata come ora UTC, 1–2 ore
                // fuori; e l'evento durava zero minuti. Con l'ora dura due ore, senza ora tutto il giorno.
                start: isoDaRoma(extracted.eventDate, extracted.eventTime || "00:00"),
                end: new Date(Date.parse(isoDaRoma(extracted.eventDate, extracted.eventTime || "00:00")) + (extracted.eventTime ? 2 : 24) * 3600000).toISOString(),
                source: "ticket-alerts",
                createdAt: now.toISOString(),
              };
              await addAppointment(newAppointment);
              ownAppointments.push(newAppointment);   // due mail dello stesso evento nello stesso giro (ordine e biglietto) non lo raddoppiano
              return newAppointment.id;
            })();
        if (document) {
          await addAppointmentDocument(appointmentId, document);
        }
      } else {
        // Trovato solo su un calendario esterno (iCal) — non scrivibile,
        // nessun posto dove allegare il documento perché il riepilogo
        // mattutino lo mandi da solo. Resta in coda qui, consegnato il
        // giorno stesso senza toccare l'evento esterno.
        await createTicketDelivery({
          id: crypto.randomUUID(),
          eventName: extracted.eventName,
          eventDate: extracted.eventDate,
          appointmentId: null,
          document,
          emailSnippet: email.snippet,
          createdAt: now.toISOString(),
        });
      }

      // Se l'email contiene uno o più voli (andata o A/R): salva i dettagli in Viaggi,
      // accoda Ivy sul Mac (o paracadute cloud se < 24h) e segna anche eventuale ritorno in calendario.
      if (Array.isArray(extracted.voli) && extracted.voli.length > 0) {
        await salvaVoliEAccodaRicerca(extracted.voli).catch((err) =>
          console.error("avvisi biglietti: salvataggio voli fallito (non bloccante):", err?.message || err)
        );
        for (const tratta of extracted.voli.slice(1)) {
          if (!tratta.data) continue;
          const titoloRitorno = `Volo ${[tratta.origine || tratta.aeroportoPartenza, tratta.destinazione || tratta.aeroportoArrivo].filter(Boolean).join("–") || tratta.numeroVolo || "ritorno"}`;
          const matchRit = findMatchingAppointment(titoloRitorno, tratta.data, ownAppointments, externalEvents);
          if (!matchRit) {
            const startIso = isoDaRoma(tratta.data, tratta.ora || "00:00");
            const ritAppt = {
              id: crypto.randomUUID(),
              title: titoloRitorno + (tratta.compagnia ? ` (${tratta.compagnia})` : ""),
              start: startIso,
              end: new Date(Date.parse(startIso) + (tratta.ora ? 2 : 24) * 3600000).toISOString(),
              source: "ticket-alerts",
              createdAt: now.toISOString(),
            };
            await addAppointment(ritAppt);
            ownAppointments.push(ritAppt);
          }
        }
      }
    } catch (error) {
      console.error("avvisi biglietti: candidato non processato, lo metto fra quelli da controllare:", error);
      daControllare.push(email);
    }
  }
  if (daControllare.length) {
    const n = daControllare.length;
    await notifica({
      tipo: "biglietto",
      titolo: n === 1 ? "Una mail da controllare a mano" : `${n} mail da controllare a mano`,
      testo: `Sembrano biglietti o prenotazioni, ma non sono riuscito a leggerci dentro un evento con una data chiara:\n\n${daControllare
        .map((e) => `• ${e.subject}\n  Da: ${e.from}${e.snippet ? `\n  ${e.snippet}` : ""}`)
        .join("\n\n")}`,
      breve: n === 1 ? `Da controllare: ${daControllare[0].subject}` : `${n} mail sembrano biglietti ma non riesco a leggerle`,
    }).catch(() => {});
  }
}

async function deliverDueTickets() {
  const today = getTodayKey();
  const pending = await readPendingTicketDeliveries(today);
  if (pending.length === 0) return;

  // Accorpa in un solo avviso tutti i biglietti di oggi su calendari esterni (mai N messaggi a raffica).
  const title = pending.length === 1
    ? `🎫 Per oggi: ${pending[0].eventName}`
    : `🎫 ${pending.length} biglietti per oggi`;
  const body = pending.length === 1
    ? (pending[0].document
        ? `Il biglietto è nella tua posta (evento su calendario esterno).\n\n${pending[0].emailSnippet || ""}`.trim()
        : (pending[0].emailSnippet || "Controlla il biglietto nella posta.").trim())
    : pending.map((d) => {
        const nota = d.emailSnippet ? ` — ${d.emailSnippet.slice(0, 90)}` : d.document ? " — controllalo nella posta" : "";
        return `• ${d.eventName}${nota}`;
      }).join("\n");

  try {
    await sendPush({ title, body, url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=home`, tag: "ticket" });
    const nowIso = new Date().toISOString();
    for (const delivery of pending) {
      await markTicketDelivered(delivery.id, nowIso).catch((err) =>
        console.error("avvisi biglietti: markTicketDelivered fallito:", err)
      );
    }
  } catch (error) {
    console.error("avvisi biglietti: consegna del giorno fallita, ritento al prossimo giro:", error);
  }
}

// Il controllo della lista di interessi (punto 2 della richiesta) è
// indipendente da Gmail — gira anche senza Google collegato, o con gli
// avvisi Gmail disattivati. Un solo giro al giorno, come il resto di
// questo cron.
async function checkWatchlist() {
  const { items, state } = await readTicketWatchlist();
  if (items.length === 0) return;

  // La squadra del cuore (scheda Sport) decide quali biglietti cercare per
  // una partita: normali in casa, settore ospiti in trasferta.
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
      console.error(`controllo biglietti "${item}" fallito, riprovo al prossimo giro:`, error);
    }
  }

  // Accorpa tutti gli avvisi della lista d'attesa in UN solo messaggio (Push + WhatsApp + Notifiche).
  if (pronti.length > 0) {
    try {
      const singolo = pronti.length === 1;
      const titolo = singolo ? pronti[0].item : `${pronti.length} novità dalla lista d'attesa`;
      const testo = singolo
        ? (pronti[0].result.sourceUrl ? `${pronti[0].result.alert}\n\nFonte: ${pronti[0].result.sourceUrl}` : pronti[0].result.alert)
        : pronti.map(({ item, result }) =>
            `• *${item}* — ${result.alert}${result.sourceUrl ? `\n  🔗 ${result.sourceUrl}` : ""}`
          ).join("\n\n");
      const breve = singolo
        ? `${pronti[0].item}: ${pronti[0].result.alert}`
        : `${pronti.length} novità: ${pronti.slice(0, 3).map((x) => x.item).join(", ")}`;
      await notifica({ tipo: "biglietto", titolo, testo, breve });
      const nowIso = new Date().toISOString();
      for (const { item, known, result } of pronti) {
        const alerts = [...known.alerts, { text: result.alert, key: result.alertKey || "", at: nowIso, sourceUrl: result.sourceUrl || null }];
        nextState[item] = { summary: result.summary, alerts: alerts.slice(-10) };
      }
      changed = true;
    } catch (error) {
      console.error("controllo biglietti: invio notifica accorpata fallito, riprovo al prossimo giro:", error);
    }
  }
  if (changed) await writeTicketWatchlistState(nextState);
}

// Controlla la posta per i biglietti, li collega (o crea) un evento sul
// calendario, li consegna con una notifica push il giorno stesso, e tiene
// d'occhio gli artisti/eventi in lista — stessa protezione via CRON_SECRET del
// riepilogo mattutino, stesso motivo (un cron non ha un cookie di sessione).
export async function GET(request) {
  if (!process.env.CRON_SECRET) {
    console.error("avvisi biglietti: CRON_SECRET non impostata, rifiuto per sicurezza");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const config = await readTicketAlertsConfig();
  const results = { imported: false, delivered: false, watchlist: false };

  if (config.enabled && config.refreshToken) {
    try {
      await importNewTickets(config);
      // le altre caselle Google (dic 2026, es. quella del Ateneo): stesso giro, stessa finestra di tempo; una che non va non
      // ferma le altre né fa ripetere il giro della principale
      for (const c of await readAltreCaselle().catch(() => [])) {
        await importNewTickets(config, gmail, { refreshToken: c.refreshToken }).catch((e) => console.error(`avvisi biglietti: casella ${c.email} non letta:`, e?.message || e));
      }
      await recordTicketAlertsCheck(new Date().toISOString());
      results.imported = true;
    } catch (error) {
      console.error("avvisi biglietti: giro di importazione fallito:", error);
      // Non si aggiorna lastCheckedAt su un giro fallito — il prossimo
      // giro deve ricontrollare la stessa finestra, non saltarla come se
      // fosse andata bene.
    }
  }

  // Libero Mail (IMAP) è alternativo a Gmail — un utente, una casella — ma niente vieta che entrambi siano attivi: girano
  // indipendenti, ognuno col suo esito.
  if (haFunzione("libero") && config.liberoEnabled && liberoMail.isLiberoConfigured()) {
    try {
      await importNewTickets(config, liberoMail, {});
      await recordTicketAlertsCheck(new Date().toISOString());
      results.imported = true;
    } catch (error) {
      console.error("avvisi biglietti (Libero Mail): giro di importazione fallito:", error);
    }
  }

  try {
    await deliverDueTickets();
    results.delivered = true;
  } catch (error) {
    console.error("avvisi biglietti: giro di consegna fallito:", error);
  }

  // Nel giro pomeridiano (?slot=pomeriggio) controlliamo solo la posta e le consegne del giorno,
  // senza ripetere le ricerche web della lista interessi (che restano una volta al giorno al mattino).
  const soloPosta = new URL(request.url).searchParams.get("slot") === "pomeriggio";
  if (!soloPosta) {
    try {
      await checkWatchlist();
      results.watchlist = true;
    } catch (error) {
      console.error("avvisi biglietti: controllo lista interessi fallito:", error);
    }
  }

  return NextResponse.json({ ok: true, ...results });
}
