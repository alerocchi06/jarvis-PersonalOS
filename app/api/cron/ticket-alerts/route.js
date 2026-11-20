import { NextResponse } from "next/server";
import {
  readTicketAlertsConfig,
  recordTicketAlertsCheck,
  readAppointments,
  addAppointment,
  addAppointmentDocument,
  createTicketDelivery,
  readPendingTicketDeliveries,
  markTicketDelivered,
  readTicketWatchlist,
  writeTicketWatchlistState,
  readProfile,
} from "@/lib/store";
import * as gmail from "@/lib/gmail";
import * as liberoMail from "@/lib/liberoMail";
import { haFunzione } from "@/lib/app";
import { extractEventFromEmail } from "@/lib/ticketExtraction";
import { checkWatchlistItem, normalizeWatchState } from "@/lib/ticketWatch";
import { getCalendarEvents } from "@/lib/calendar";
import { sendPush } from "@/lib/push";
import { getTodayKey } from "@/lib/date";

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
function findMatchingAppointment(eventName, eventDate, ownAppointments, externalEvents) {
  for (const appt of ownAppointments) {
    if (appt.start?.slice(0, 10) === eventDate && looksLikeSameEvent(eventName, appt.title)) {
      return { kind: "own", appointment: appt };
    }
  }
  for (const ev of externalEvents) {
    if (ev.start?.slice(0, 10) === eventDate && looksLikeSameEvent(eventName, ev.title)) {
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

  const [ownAppointments, icalResult] = await Promise.all([
    readAppointments(),
    getCalendarEvents().catch(() => ({ events: [] })),
  ]);
  const externalEvents = icalResult.events || [];

  for (const email of candidates) {
    try {
      const { bodyText, attachments } = await mail.getMessageContent({ ...mailArgs, messageId: email.id });
      const extracted = await extractEventFromEmail({ subject: email.subject, from: email.from, bodyText });

      if (!extracted) {
        // Non sono riuscito a leggerci dentro un evento vero — meglio
        // avvisare con quello che c'è (Da/Oggetto/anteprima) che perderla
        // in silenzio, l'utente decide lui cosa farne (richiesto
        // esplicitamente: "se non riesce a farlo mi deve avvisare").
        await sendPush({
          title: "🎫 Email che sembra un biglietto",
          body: `Non sono riuscito a leggerci dentro un evento con una data chiara — te la giro così:\n\n${email.subject}\nDa: ${email.from}\n\n${email.snippet}`,
          url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=settings`,
          tag: "ticket",
        });
        continue;
      }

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
                start: `${extracted.eventDate}T${extracted.eventTime || "00:00"}:00`,
                end: `${extracted.eventDate}T${extracted.eventTime || "00:00"}:00`,
                source: "ticket-alerts",
                createdAt: now.toISOString(),
              };
              await addAppointment(newAppointment);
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
    } catch (error) {
      console.error("avvisi biglietti: candidato non processato, avviso e continuo:", error);
      await sendPush({
        title: "🎫 Possibile biglietto non collegato",
        body: `Non sono riuscito a collegarlo automaticamente a un evento:\n\n${email.subject}\nDa: ${email.from}\n\n${email.snippet}`,
        url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=settings`,
        tag: "ticket",
      }).catch(() => {});
    }
  }
}

async function deliverDueTickets() {
  const today = getTodayKey();
  const pending = await readPendingTicketDeliveries(today);
  for (const delivery of pending) {
    const caption = `🎫 Per oggi: ${delivery.eventName}`;
    try {
      // Questi biglietti sono legati a un evento di un calendario ESTERNO
      // (iCal), dove Jarvis non ha nessun posto dove allegare il file (vedi
      // il commento su ticket_deliveries in lib/store.js) — una notifica
      // push non può portare un allegato come faceva sendDocument su
      // Telegram, quindi qui si può solo avvisare che il file esiste.
      const body = delivery.document
        ? `Il biglietto è arrivato via email ma non ho un evento mio a cui allegarlo (è su un calendario esterno) — controllalo nella posta.\n\n${delivery.emailSnippet || ""}`.trim()
        : (delivery.emailSnippet || "").trim();
      await sendPush({ title: caption, body, url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=home`, tag: "ticket" });
      await markTicketDelivered(delivery.id, new Date().toISOString());
    } catch (error) {
      console.error("avvisi biglietti: consegna del giorno fallita, ritento al prossimo giro:", error);
    }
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
      console.error(`controllo biglietti "${item}" fallito, riprovo al prossimo giro:`, error);
    }
  }
  if (changed) await writeTicketWatchlistState(nextState);
}

// Controlla la posta per i biglietti, li collega (o crea) un evento sul
// calendario, li consegna con una notifica push il giorno stesso, e tiene
// d'occhio gli artisti/eventi in lista — stessa protezione via CRON_SECRET del
// riepilogo mattutino, stesso motivo (un cron non ha un cookie di sessione).
export async function GET(request) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET) {
    console.error("avvisi biglietti: CRON_SECRET non impostata, rifiuto per sicurezza");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const config = await readTicketAlertsConfig();
  const results = { imported: false, delivered: false, watchlist: false };

  if (config.enabled && config.refreshToken) {
    try {
      await importNewTickets(config);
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

  try {
    await checkWatchlist();
    results.watchlist = true;
  } catch (error) {
    console.error("avvisi biglietti: controllo lista interessi fallito:", error);
  }

  return NextResponse.json({ ok: true, ...results });
}
