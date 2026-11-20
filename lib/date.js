// "Che giorno è oggi?" ha una sola risposta nel codice — Parte 5, regola 5.
// Usa sempre questa funzione, mai `new Date()` direttamente, per calcolare
// la data di "oggi": sul server l'orologio è in UTC, e senza questa funzione
// le abitudini si azzerano nel cuore della notte invece che a mezzanotte tua.

const TIMEZONE = process.env.USER_TIMEZONE || "Europe/Rome";

function keyFormatter() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

// Restituisce la data odierna nel fuso dell'utente, come "AAAA-MM-GG".
export function getTodayKey() {
  return keyFormatter().format(new Date());
}

// Stessa cosa, ma per una Date arbitraria — utile per test e per calcoli
// all'indietro (es. la striscia delle abitudini).
export function getDateKey(date) {
  return keyFormatter().format(date);
}

export function getTimezone() {
  return TIMEZONE;
}

// L'ora corrente nel fuso dell'utente (0-23) — serve a capire se è il
// momento di uno spuntino o di un pasto vero e proprio (suggerimenti di
// Nutrizione), mai calcolabile con new Date().getHours() sul server.
export function getCurrentHour() {
  return getHourOf(new Date());
}

// Stessa cosa di getCurrentHour, ma per un istante arbitrario — serve al
// cron dei promemoria pasti per sapere IN CHE FASCIA ORARIA (nel fuso
// dell'utente, non UTC) è stato registrato un pasto passato, non solo
// "adesso che ora è".
export function getHourOf(date) {
  const formatted = new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hour12: false }).format(date);
  return Number(formatted);
}

// Un istante (ISO, di solito in UTC con la "Z") scritto come lo leggeresti
// tu, nel tuo fuso: "ven 6 nov, 16:30". Per chi riceve dati dal calendario e
// non deve convertire a mente — un modello lo sbaglia di un'ora (successo
// davvero con l'AI gratuita: scriveva l'orario UTC come se fosse locale).
export function formatLocal(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("it-IT", { timeZone: TIMEZONE, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
