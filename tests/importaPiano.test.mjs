import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiRisposta, unisciUniversita, appuntamentiDaEventi, isoDaRoma, ora, data, giorno, istruzioni } from "../lib/importaPiano.js";
import { getHourOf } from "../lib/date.js";

test("orari, date e giorni scritti in modi diversi", () => {
  assert.equal(ora("8.30"), "08:30");
  assert.equal(ora("14:05"), "14:05");
  assert.equal(ora("25:00"), null);
  assert.equal(data("2027-02-30"), null);
  assert.equal(data("2027-02-03"), "2027-02-03");
  assert.equal(giorno("Mercoledì"), 2);
  assert.equal(giorno("THU"), 3);
  assert.equal(giorno(6), 6);
  assert.equal(giorno("boh"), null);
  assert.match(istruzioni("2026-12-03"), /2026-12-03/);
});

test("la risposta dell'AI, anche con testo intorno, diventa un'anteprima pulita", () => {
  const raw = 'Ecco:\n```json\n' + JSON.stringify({
    lezioni: [
      { materia: "Analisi I", giorno: "lunedì", inizio: "8.30", fine: "10:00", aula: "7T" },
      { materia: "Analisi I", giorno: "lunedì", inizio: "08:30", fine: "10:00" },        // doppione
      { materia: "Fisica", giorno: "martedì", inizio: "10:00", fine: null },           // senza fine: scartata
    ],
    esami: [{ materia: "Algebra", data: "2027-01-20", ora: "9:00", luogo: null }, { materia: "Chimica", data: "20 gennaio" }],
    eventi: [{ titolo: "Ricevimento", data: "2026-12-10", inizio: "15:00", fine: "14:00" }],
    dubbi: ["La riga 4 non è chiara"],
  }) + "\n```";
  const a = leggiRisposta(raw);
  assert.equal(a.lezioni.length, 1);
  assert.deepEqual(a.lezioni[0], { materia: "Analisi I", giorno: 0, inizio: "08:30", fine: "10:00", aula: "7T", dal: null, al: null });
  assert.equal(a.esami.length, 1);
  assert.equal(a.esami[0].ora, "09:00");
  assert.equal(a.eventi[0].fine, null, "una fine prima dell'inizio si toglie");
  assert.equal(a.dubbi[0], "La riga 4 non è chiara");
  assert.match(a.dubbi[1], /Fisica/);
  assert.match(a.dubbi[1], /Chimica/);
});

test("una risposta senza la forma giusta è null (si riprova con l'altra AI)", () => {
  assert.equal(leggiRisposta("non ho capito"), null);
  assert.equal(leggiRisposta('{"ciao": 1}'), null);
  assert.deepEqual(leggiRisposta('{"lezioni": [], "esami": [], "eventi": [], "dubbi": ["non è un piano"]}').dubbi, ["non è un piano"]);
});

test("reimportare sostituisce le lezioni importate prima, lascia quelle a mano e di Ateneo, non raddoppia gli esami", () => {
  const prima = {
    schedule: [
      { id: "a-mano", subject: "Inglese", day: 4, start: "09:00", end: "11:00" },
      { id: "orario-x", subject: "Analisi I", day: 0, start: "08:30", end: "10:00", src: "orario" },
      { id: "import-vecchia", subject: "Vecchia", day: 1, start: "08:00", end: "09:00", src: "import" },
    ],
    exams: [{ id: "e1", subject: "Algebra", date: "2027-01-20", topics: [{ id: "t", done: true }] }],
    plan: { qualcosa: true },
  };
  const dopo = unisciUniversita(prima, {
    lezioni: [{ materia: "Fisica", giorno: 1, inizio: "10:00", fine: "12:00", aula: null, dal: "2027-02-22", al: "2027-06-04" }],
    esami: [{ materia: "algebra", data: "2027-01-20", ora: null, luogo: null }, { materia: "Fisica", data: "2027-06-20", ora: "09:00", luogo: "Aula 1" }],
  });
  assert.deepEqual(dopo.schedule.map((c) => c.id).filter((id) => !id.startsWith("import-")), ["orario-x", "a-mano"]);
  assert.ok(!dopo.schedule.some((c) => c.subject === "Vecchia"));
  assert.ok(dopo.schedule.some((c) => c.subject === "Fisica" && c.src === "import"));
  assert.equal(dopo.exams.length, 2, "Algebra c'era già");
  assert.deepEqual(dopo.exams[0].topics, [{ id: "t", done: true }], "la checklist resta");
  assert.equal(dopo.scheduleFrom, "2027-02-22");
  assert.equal(dopo.scheduleTo, "2027-06-04");
  assert.equal(dopo.plan, prima.plan, "il resto non si tocca");
  const ancora = unisciUniversita(dopo, { lezioni: [{ materia: "Fisica", giorno: 1, inizio: "10:00", fine: "12:00" }], esami: [] });
  assert.equal(ancora.schedule.filter((c) => c.subject === "Fisica").length, 1, "stesso import due volte: una lezione sola");
});

test("eventi → appuntamenti: ora di Roma, durata, tutto il giorno, niente doppioni", () => {
  assert.equal(isoDaRoma("2027-01-15", "10:00"), "2027-01-15T09:00:00.000Z");   // inverno: +1
  assert.equal(isoDaRoma("2027-07-15", "10:00"), "2027-07-15T08:00:00.000Z");   // estate: +2
  let n = 0;
  const opz = { nuovoId: () => `id${++n}`, adesso: "2026-12-03T10:00:00.000Z" };
  const eventi = [
    { titolo: "Revisione", data: "2027-01-15", inizio: "10:00", fine: null, luogo: "Aula 5" },
    { titolo: "Scadenza tesina", data: "2027-01-20", inizio: null, fine: null, luogo: null },
  ];
  const a = appuntamentiDaEventi(eventi, [], opz);
  assert.equal(a[0].title, "Revisione · Aula 5");
  assert.equal(a[0].end, "2027-01-15T10:00:00.000Z");
  assert.equal(a[1].start, "2027-01-19T23:00:00.000Z");
  assert.equal(a[1].end, "2027-01-20T23:00:00.000Z");
  assert.equal(a[0].source, "import-piano");
  assert.equal(appuntamentiDaEventi(eventi, a, opz).length, 0, "reimportare non li raddoppia");
});

test("regressione fuso e ora legale: isoDaRoma nei giorni di cambio ora e getHourOf con stringa ISO", () => {
  // 29 marzo 2026 alle 01:30 di Roma è ancora CET (+01:00) → 00:30 UTC (prima del fix usciva 23:30 UTC del 28!)
  assert.equal(isoDaRoma("2026-03-29", "01:30"), "2026-03-29T00:30:00.000Z");
  // 29 marzo 2026 alle 03:30 di Roma è già CEST (+02:00) → 01:30 UTC
  assert.equal(isoDaRoma("2026-03-29", "03:30"), "2026-03-29T01:30:00.000Z");
  // 25 ottobre 2026 alle 01:30 di Roma è ancora CEST (+02:00) → 23:30 UTC del 24
  assert.equal(isoDaRoma("2026-10-25", "01:30"), "2026-10-24T23:30:00.000Z");
  // getHourOf accetta sia Date sia stringa ISO, e restituisce 0 a mezzanotte (mai 24)
  assert.equal(getHourOf("2026-12-13T23:30:00.000Z"), 0);
  assert.equal(getHourOf(new Date("2026-12-13T18:00:00.000Z")), 19);
  assert.ok(Number.isNaN(getHourOf("non-una-data")));
});
