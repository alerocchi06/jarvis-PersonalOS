import ICAL from "ical.js";
import { fetchT } from "@/lib/fetchTimeout";

// Parser iCal in puro JavaScript (Parte 5.2 / Parte 8): alcune librerie più
// diffuse si appoggiano a funzioni native di Node che il bundler serverless
// rompe in fase di deploy. ical.js non ha questo problema.
//
// Supporta più calendari insieme: CALENDAR_ICAL_URLS è una lista separata
// da virgole (Google, iCloud, calendari pubblici di terzi — qualunque cosa
// parli iCal). Ogni evento porta il nome del calendario di provenienza.

const CACHE_TTL_MS = 5 * 60 * 1000;
// La scheda permette di sfogliare avanti e indietro (Parte 5.2 estesa): la
// finestra copre un margine di passato e di futuro, non solo i 14 giorni
// avanti della versione originale. Un mese indietro e due avanti bastano
// per qualunque sfoglio reale — oltre, la settimana risulta semplicemente
// vuota (nessun errore), non serve un limite più largo "giusto in caso".
const PAST_WINDOW_DAYS = 30;
const FUTURE_WINDOW_DAYS = 60;
const MAX_OCCURRENCES = 500; // una regola senza fine non deve girare all'infinito

let cache = { events: null, expiresAt: 0, key: null };

function normalizeUrl(url) {
  // webcal:// è solo https:// con un altro nome — Apple lo usa così.
  return url.trim().replace(/^webcal:\/\//i, "https://");
}

function getConfiguredUrls() {
  const raw = process.env.CALENDAR_ICAL_URLS || process.env.GOOGLE_CALENDAR_ICAL_URL || "";
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .map(normalizeUrl);
}

async function fetchOneFeed(url, rangeStart, rangeEnd, rangeStartICAL, rangeEndICAL) {
  // La cache qui sotto (in un semplice oggetto in memoria) funziona solo
  // finché la stessa istanza serverless resta calda — su Vercel non è
  // garantito da una richiesta all'altra. `next.revalidate` fa cache
  // dell'HTTP effettivo verso il calendario esterno a un livello che
  // sopravvive anche a un'istanza fredda, così anche il primo caricamento
  // dopo un po' di inattività non aspetta sempre una chiamata di rete vera
  // verso Google/iCloud.
  const res = await fetchT(url, { next: { revalidate: CACHE_TTL_MS / 1000 } });
  if (!res.ok) {
    throw new Error(`${res.status}`);
  }
  const text = await res.text();

  const jcalData = ICAL.parse(text);
  const comp = new ICAL.Component(jcalData);
  const calendarName = comp.getFirstPropertyValue("x-wr-calname") || new URL(url).hostname;
  const vevents = comp.getAllSubcomponents("vevent");

  const events = [];
  // allDay: un evento "tutto il giorno" (DTSTART;VALUE=DATE — compleanni,
  // scadenze) non ha un'ora; senza questo flag la scheda mostrava "00:00"
  // o "02:00" a seconda del fuso del server, e lo contava in conflitto con
  // ogni altro impegno della giornata.
  // `location`: il luogo dell'evento (LOCATION nel feed), se c'è — la
  // scheda ci mette un 📍 che apre le mappe. Solo la stringa, corta.
  const pushIfInRange = (title, startTime, endTime, location) => {
    const start = startTime.toJSDate();
    const end = endTime.toJSDate();
    if (end >= rangeStart && start <= rangeEnd) {
      const loc = typeof location === "string" && location.trim() ? location.trim().slice(0, 120) : null;
      events.push({ title: title || "(senza titolo)", start: start.toISOString(), end: end.toISOString(), calendar: calendarName, allDay: Boolean(startTime.isDate), ...(loc ? { location: loc } : {}) });
    }
  };

  // Un'occorrenza modificata di un evento ricorrente (solo quel giovedì
  // spostato alle 18) arriva nel feed come VEVENT a parte, con lo stesso
  // UID e un RECURRENCE-ID. Trattarla come evento singolo — com'era —
  // la mostrava due volte: all'ora nuova (il VEVENT a parte) e a quella
  // vecchia (l'iteratore della regola, che di quella modifica non sapeva
  // niente). Qui si raggruppano per UID: le eccezioni si agganciano alla
  // regola (relateException) e ogni occorrenza chiede a
  // getOccurrenceDetails l'orario e il titolo veri, che tengono conto
  // della modifica.
  const byUid = new Map();
  for (const vevent of vevents) {
    const event = new ICAL.Event(vevent);
    const entry = byUid.get(event.uid) || { master: null, exceptions: [] };
    if (event.isRecurrenceException()) entry.exceptions.push(event);
    else entry.master = event;
    byUid.set(event.uid, entry);
  }

  for (const { master, exceptions } of byUid.values()) {
    if (!master) {
      // Eccezioni senza la loro regola (feed parziale): eventi singoli.
      for (const ex of exceptions) pushIfInRange(ex.summary, ex.startDate, ex.endDate, ex.location);
      continue;
    }
    if (!master.isRecurring()) {
      pushIfInRange(master.summary, master.startDate, master.endDate, master.location);
      continue;
    }
    for (const ex of exceptions) master.relateException(ex);
    const iterator = master.iterator();
    let next;
    let count = 0;
    while ((next = iterator.next()) && count < MAX_OCCURRENCES) {
      count++;
      if (next.compare(rangeEndICAL) > 0) break;
      if (next.compare(rangeStartICAL) < 0) continue;
      const details = master.getOccurrenceDetails(next);
      pushIfInRange(details.item.summary, details.startDate, details.endDate, details.item.location);
    }
  }

  return events;
}

// La cache vive in memoria di processo: sul Percorso Locale il server è uno
// solo e resta acceso, quindi qui funziona sempre — non solo "quando c'è",
// come sarebbe su un ambiente serverless.
export async function getCalendarEvents() {
  const urls = getConfiguredUrls();
  if (urls.length === 0) {
    return { configured: false, events: [], errors: [] };
  }

  const cacheKey = urls.join(",");
  const now = Date.now();
  if (cache.events && cache.expiresAt > now && cache.key === cacheKey) {
    return { configured: true, events: cache.events, errors: cache.errors || [] };
  }

  const rangeStart = new Date();
  rangeStart.setDate(rangeStart.getDate() - PAST_WINDOW_DAYS);
  const rangeEnd = new Date();
  rangeEnd.setDate(rangeEnd.getDate() + FUTURE_WINDOW_DAYS);
  const rangeStartICAL = ICAL.Time.fromJSDate(rangeStart, false);
  const rangeEndICAL = ICAL.Time.fromJSDate(rangeEnd, false);

  const results = await Promise.allSettled(
    urls.map((url) => fetchOneFeed(url, rangeStart, rangeEnd, rangeStartICAL, rangeEndICAL))
  );

  const events = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      events.push(...r.value);
    } else {
      errors.push(`${new URL(urls[i]).hostname}: ${r.reason.message || r.reason}`);
    }
  });

  events.sort((a, b) => a.start.localeCompare(b.start));
  cache = { events, expiresAt: now + CACHE_TTL_MS, key: cacheKey, errors };
  return { configured: true, events, errors };
}
