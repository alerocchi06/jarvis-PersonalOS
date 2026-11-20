import { DAVClient, DAVNamespaceShort } from "tsdav";
import { APP } from "./app.js";

// Un evento aggiunto o tolto su Jarvis compare (o sparisce) sul Calendario
// di Apple in pochi secondi — un push vero via CalDAV a ogni cattura o
// cancellazione, non un'esportazione periodica che Apple ricontrolla ogni
// tanto. Silenzioso se le credenziali non sono configurate
// (APPLE_ID_EMAIL / APPLE_CALDAV_APP_PASSWORD in .env.local): Jarvis
// funziona lo stesso, solo senza questo pezzo — mai un errore che blocca
// la cattura vera.
//
// Apple non ha un'API REST per il Calendario: CalDAV (RFC 4791, XML su
// WebDAV) è l'unica via, e richiede una password specifica per l'app
// (non quella dell'Apple ID) generata su appleid.apple.com. tsdav fa la
// scoperta dell'account (well-known → principal → calendar-home-set →
// calendari) internamente — nessuna XML scritta a mano qui.
let clientPromise = null;
let calendarPromise = null;

async function getClient() {
  const username = process.env.APPLE_ID_EMAIL;
  const password = process.env.APPLE_CALDAV_APP_PASSWORD;
  if (!username || !password) return null;
  if (!clientPromise) {
    clientPromise = (async () => {
      const client = new DAVClient({
        serverUrl: "https://caldav.icloud.com",
        credentials: { username, password },
        authMethod: "Basic",
        defaultAccountType: "caldav",
      });
      await client.login();
      return client;
    })().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

// Un calendario tutto suo, non mischiato nel Calendario personale — per
// nome, non per un id salvato da qualche parte: se APPLE_CALENDAR_NAME
// non è impostato, cerca (o crea, la prima volta) un calendario chiamato
// "Jarvis". Le volte dopo lo ritrova e basta.
async function getCalendar(client) {
  if (!calendarPromise) {
    const wanted = (process.env.APPLE_CALENDAR_NAME?.trim() || `${APP.nome}`).toLowerCase();
    calendarPromise = client.fetchCalendars().then(async (calendars) => {
      const existing = calendars.find((c) => (typeof c.displayName === "string" ? c.displayName : "").trim().toLowerCase() === wanted);
      if (existing) return existing;
      return createCalendar(client, process.env.APPLE_CALENDAR_NAME?.trim() || `${APP.nome}`);
    });
  }
  return calendarPromise;
}

async function createCalendar(client, name) {
  const homeUrl = client.account?.homeUrl;
  if (!homeUrl) return null;
  const url = new URL(`${crypto.randomUUID()}/`, homeUrl).toString();
  await client.makeCalendar({
    url,
    props: {
      [`${DAVNamespaceShort.DAV}:displayname`]: name,
      [`${DAVNamespaceShort.CALDAV}:supported-calendar-component-set`]: {
        [`${DAVNamespaceShort.CALDAV}:comp`]: { _attributes: { name: "VEVENT" } },
      },
    },
  });
  const calendars = await client.fetchCalendars();
  return (
    calendars.find((c) => c.url === url) ||
    calendars.find((c) => (typeof c.displayName === "string" ? c.displayName : "") === name) ||
    null
  );
}

function toICalDate(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeICalText(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function buildVEvent({ uid, title, start, end }) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${APP.nome}//Calendario//IT`,
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${toICalDate(new Date().toISOString())}`,
    `DTSTART:${toICalDate(start)}`,
    `DTEND:${toICalDate(end)}`,
    `SUMMARY:${escapeICalText(title)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// Ritorna l'URL dell'evento appena creato (da salvare sull'appuntamento,
// serve per poterlo cancellare più avanti) — o null se le credenziali
// mancano o qualcosa è andato storto: mai un errore che risale fino alla
// cattura che lo ha generato.
export async function pushAppleCalendarEvent({ id, title, start, end }) {
  try {
    const client = await getClient();
    if (!client) return null;
    const calendar = await getCalendar(client);
    if (!calendar) return null;

    const uid = `jarvis-${id}`;
    const filename = `${uid}.ics`;
    const res = await client.createCalendarObject({
      calendar,
      iCalString: buildVEvent({ uid, title, start, end }),
      filename,
    });
    if (!res.ok) return null;
    return new URL(filename, calendar.url).toString();
  } catch {
    return null;
  }
}

export async function deleteAppleCalendarEvent(url) {
  if (!url) return;
  try {
    const client = await getClient();
    if (!client) return;
    await client.deleteCalendarObject({ calendarObject: { url } });
  } catch {
    // Se è già sparito anche lato Apple (cancellato a mano, o mai
    // arrivato perché le credenziali non c'erano al momento della
    // creazione), va bene lo stesso — l'appuntamento su Jarvis è la
    // fonte di verità, questo è solo un riflesso.
  }
}
