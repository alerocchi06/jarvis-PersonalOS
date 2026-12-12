// Lezioni ed esami dell'Università dentro il calendario (dic 2026, idea 35 approvata dall'utente): l'orario settimanale e gli esami
// stanno in profile.university, il calendario li mostra accanto agli altri impegni. Pura: niente rete, l'istante "adesso" arriva da
// fuori. Provata in tests/calendarioUni.test.mjs. Chi la usa: app/api/calendar/route.js.
import { isoDaRoma } from "./importaPiano.js";

export const CALENDARIO_UNI = "Università";
// Senza le date dei corsi (scheduleFrom/scheduleTo) l'orario potrebbe essere vecchio: si mostra solo da una settimana fa a due
// settimane avanti, la stessa finestra che Ateneo aggiorna da solo (lib/orarioServer.js).
const SENZA_DATE_INDIETRO = 7;
const SENZA_DATE_AVANTI = 14;
const DURATA_ESAME_ORE = 2;

const giornoKey = (ms) => new Date(ms).toISOString().slice(0, 10);
// giorno della settimana di una data AAAA-MM-GG, 0 = lunedì (come schedule[].day)
const giornoSettimana = (key) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
const piuGiorni = (key, n) => giornoKey(Date.parse(`${key}T12:00:00Z`) + n * 86400000);
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Gli eventi del calendario per l'orario e gli esami, fra `da` e `a` (date AAAA-MM-GG, comprese).
 * `oggi` serve per la finestra stretta quando l'orario non ha date.
 */
export function eventiUniversita({ schedule = [], scheduleFrom = null, scheduleTo = null, exams = [] } = {}, { da, a, oggi }) {
  const eventi = [];
  const inizio = [da, scheduleFrom || piuGiorni(oggi, -SENZA_DATE_INDIETRO)].sort()[1];
  const fine = [a, scheduleTo || piuGiorni(oggi, SENZA_DATE_AVANTI)].sort()[0];
  const lezioni = (schedule || []).filter((c) => c && c.subject && Number.isInteger(c.day) && /^\d\d:\d\d$/.test(c.start || "") && /^\d\d:\d\d$/.test(c.end || ""));
  if (lezioni.length && inizio <= fine) {
    for (let g = inizio; g <= fine; g = piuGiorni(g, 1)) {
      const dow = giornoSettimana(g);
      for (const c of lezioni) {
        if (c.day !== dow) continue;
        eventi.push({
          uid: `uni-${c.id || norm(c.subject)}-${g}`,   // non "id": per il calendario "id" vuol dire appuntamento proprio (allega, elimina)
          title: c.subject,
          start: isoDaRoma(g, c.start),
          end: isoDaRoma(g, c.end),
          calendar: CALENDARIO_UNI,
          kind: "lezione",
          allDay: false,
          ...(c.room ? { location: `aula ${c.room}` } : {}),
        });
      }
    }
  }
  for (const e of exams || []) {
    if (!e?.subject || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || "") || e.date < da || e.date > a) continue;
    const conOra = /^\d\d:\d\d$/.test(e.time || "");
    const start = isoDaRoma(e.date, conOra ? e.time : "00:00");
    eventi.push({
      uid: `uni-esame-${e.id || norm(e.subject)}`,
      title: `Esame: ${e.subject}`,
      start,
      end: new Date(Date.parse(start) + (conOra ? DURATA_ESAME_ORE * 3600000 : 86400000)).toISOString(),
      calendar: CALENDARIO_UNI,
      kind: "esame",
      allDay: !conOra,
      ...(e.location ? { location: e.location } : {}),
    });
  }
  return eventi;
}

/**
 * Toglie le lezioni che il calendario ha già da un'altra parte (per esempio il calendario di Ateneo aggiunto come iCal): stesso
 * inizio e un titolo che contiene il nome della materia. Gli esami si tengono sempre: se ci sono due volte, meglio vederli.
 */
export function senzaLezioniDoppie(eventiUni, altri) {
  const perInizio = new Map();
  for (const e of altri) {
    const t = Date.parse(e.start);
    if (!perInizio.has(t)) perInizio.set(t, []);
    perInizio.get(t).push(norm(e.title));
  }
  return eventiUni.filter((u) => u.kind !== "lezione" || !(perInizio.get(Date.parse(u.start)) || []).some((t) => stretto(t).includes(stretto(u.title))));
}

// "Analisi 1" e "Analisi1" sono la stessa materia
const stretto = (s) => norm(s).replace(/ /g, "");

/**
 * Per chi disegna le lezioni direttamente dall'orario ("La tua giornata"): toglie dagli impegni le copie di quelle stesse lezioni
 * (il calendario le contiene già, e comparivano due volte). `impegni`: [{ title, start | time, kind }], `lezioni`: [{ subject, start }].
 * Gli esami restano sempre.
 */
export function senzaCopieDiLezione(impegni, lezioni) {
  return impegni.filter((e) => {
    if (e.kind === "esame" || /^esame\b/i.test(e.title || "")) return true;
    const quando = new Date(e.start ?? e.time).getTime();
    return !lezioni.some((l) => new Date(l.start).getTime() === quando && stretto(e.title).includes(stretto(l.subject)));
  });
}

// ---------- Compleanni dal registro persone (dic 2026, idea 39): compaiono nel calendario senza doverli inserire due volte.
// `persone`: [{ name, birthday: "AAAA-MM-GG" }] (l'anno non conta). Il 29 febbraio, negli anni non bisestili, cade il 28 (come in
// lib/crmHelpers.js). Eventi di tutto il giorno nel fuso di Roma, uno per ogni anno che cade fra `da` e `a`.
export const CALENDARIO_COMPLEANNI = "Compleanni";

export function eventiCompleanni(persone = [], { da, a }) {
  const eventi = [];
  const anni = [];
  for (let y = Number(da.slice(0, 4)); y <= Number(a.slice(0, 4)); y++) anni.push(y);
  for (const p of persone || []) {
    const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(p?.birthday || "");
    if (!p?.name || !m) continue;
    const [mese, giorno] = [Number(m[1]), Number(m[2])];
    for (const y of anni) {
      const bisestile = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      const g = mese === 2 && giorno === 29 && !bisestile ? 28 : giorno;
      const key = `${y}-${String(mese).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
      if (key < da || key > a) continue;
      const start = isoDaRoma(key, "00:00");
      eventi.push({
        uid: `compleanno-${norm(p.name)}-${y}`,
        title: `🎂 Compleanno di ${p.name}`,
        start,
        end: new Date(Date.parse(start) + 86400000).toISOString(),
        calendar: CALENDARIO_COMPLEANNI,
        kind: "compleanno",
        allDay: true,
      });
    }
  }
  return eventi;
}

/** Toglie i compleanni che il calendario ha già (per esempio dal calendario di Google): stesso giorno e il nome nel titolo. */
export function senzaCompleanniDoppi(compleanni, altri) {
  const giorno = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
  return compleanni.filter((c) => {
    const nome = norm(c.title.replace("🎂 Compleanno di ", ""));
    return !altri.some((e) => giorno(e.start) === giorno(c.start) && norm(e.title).includes(nome));
  });
}
