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
  // un orario non leggibile non deve far cadere una pagina intera: format() lancerebbe un errore
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return NaN;
  const formatted = new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hourCycle: "h23" }).format(d);
  return Number(formatted);
}

// Quanti minuti il fuso dell'utente è avanti rispetto a UTC in quell'istante (60 d'inverno, 120 d'estate in Italia).
function scartoMinuti(istante) {
  const parti = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(istante))
      .map((p) => [p.type, Number(p.value)])
  );
  const comeUtc = Date.UTC(parti.year, parti.month - 1, parti.day, parti.hour, parti.minute);
  return Math.round((comeUtc - Math.floor(istante / 60000) * 60000) / 60000);
}

// "Le 15 del 9 dicembre" nel fuso dell'utente → l'istante vero, qualunque sia il fuso del server.
export function istanteLocale(anno, mese, giorno, ora = 0, minuto = 0) {
  const ipotesi = Date.UTC(anno, mese - 1, giorno, ora, minuto);
  const primo = ipotesi - scartoMinuti(ipotesi) * 60000;
  return new Date(ipotesi - scartoMinuti(primo) * 60000);
}

// Una data con ora scritta dal modello. Senza fuso, o con un fuso italiano (d'inverno il modello copia spesso il +02:00
// dell'esempio estivo), conta l'ora scritta sull'orologio italiano. Un fuso diverso o la "Z" si rispettano.
export function correggiOraLocale(testo) {
  const m = String(testo || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?([+-]\d{2}:?\d{2}|Z)?$/);
  if (!m) {
    const d = new Date(testo);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const [, anno, mese, giorno, ora, minuto, fuso] = m;
  const nostri = [scartoMinuti(Date.UTC(+anno, 0, 15)), scartoMinuti(Date.UTC(+anno, 6, 15))];
  const minutiFuso = fuso && fuso !== "Z" ? (fuso[0] === "-" ? -1 : 1) * (Number(fuso.slice(1, 3)) * 60 + Number(fuso.slice(-2))) : null;
  if (!fuso || (minutiFuso !== null && nostri.includes(minutiFuso))) return istanteLocale(+anno, +mese, +giorno, +ora, +minuto).toISOString();
  return new Date(testo).toISOString();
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

// L'istante in cui comincia un giorno "AAAA-MM-GG" in Italia (per chiedere al database "da oggi"): `${key}T00:00:00Z`
// perdeva quello fatto fra mezzanotte e l'una (o le due d'estate).
export function inizioGiorno(key) {
  const [anno, mese, giorno] = String(key).split("-").map(Number);
  return istanteLocale(anno, mese, giorno).toISOString();
}

// La fine dello "stesso tratto" del mese scorso (dal 1° allo stesso giorno di oggi), per i confronti sul telefono. Il 31 marzo
// finisce il 28 febbraio: senza il limite la data scivolava al 3 marzo e contava come "mese scorso" spese di questo mese.
export function stessoTrattoMeseScorso(adesso = new Date()) {
  const giorni = new Date(adesso.getFullYear(), adesso.getMonth(), 0).getDate();
  return new Date(adesso.getFullYear(), adesso.getMonth() - 1, Math.min(adesso.getDate(), giorni), 23, 59, 59);
}
