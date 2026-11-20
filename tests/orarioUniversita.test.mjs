import { test } from "node:test";
import assert from "node:assert/strict";
import { parteLocale, orarioDaLezioni, unisciOrario } from "../lib/orarioUniversita.js";

// due lezioni vere dei dati d'esempio dell'API (mock), in ora legale
const hci = (startsAt, endsAt, room = "Aula 1P") => ({ courseId: 252258, courseName: "Human Computer Interaction", startsAt, endsAt, place: { name: room }, type: "Lezione" });

test("parteLocale: giorno (0 = lunedì), data e ora italiane; ora legale e solare", () => {
  assert.deepEqual(parteLocale("2021-09-28T14:30:00Z"), { day: 1, data: "2021-09-28", hhmm: "16:30" });   // martedì, UTC+2
  assert.deepEqual(parteLocale("2026-11-17T14:30:00Z"), { day: 1, data: "2026-11-17", hhmm: "15:30" });   // martedì, UTC+1
  assert.deepEqual(parteLocale("2026-11-15T23:30:00Z"), { day: 0, data: "2026-11-16", hhmm: "00:30" });   // dopo mezzanotte in Italia: lunedì
  assert.equal(parteLocale("boh"), null);
});

test("orarioDaLezioni: una voce per materia, giorno, ora e aula; le ripetizioni della stessa settimana non fanno doppioni", () => {
  const lez = [
    hci("2021-09-28T14:30:00Z", "2021-09-28T17:30:00Z"),
    hci("2021-10-01T10:00:00Z", "2021-10-01T11:30:00Z"),
    hci("2021-10-05T14:30:00Z", "2021-10-05T17:30:00Z"),   // il martedì dopo: stessa voce
  ];
  const o = orarioDaLezioni(lez);
  assert.equal(o.length, 2);
  assert.deepEqual(o.map((c) => [c.subject, c.day, c.start, c.end, c.room, c.src]), [
    ["Human Computer Interaction", 1, "16:30", "19:30", "Aula 1P", "universita"],
    ["Human Computer Interaction", 4, "12:00", "13:30", "Aula 1P", "universita"],
  ]);
  // id stabili: la stessa lezione dà lo stesso id
  assert.equal(orarioDaLezioni(lez)[0].id, o[0].id);
  assert.notEqual(o[0].id, o[1].id);
});

test("orarioDaLezioni: scarta le lezioni senza materia, con date rotte o che attraversano la mezzanotte; la stessa ora in un'altra aula è un'altra voce", () => {
  const o = orarioDaLezioni([
    { courseName: "", startsAt: "2026-11-17T08:00:00Z", endsAt: "2026-11-17T09:00:00Z" },
    { courseName: "Analisi", startsAt: "boh", endsAt: "2026-11-17T09:00:00Z" },
    { courseName: "Notte", startsAt: "2026-11-17T22:30:00Z", endsAt: "2026-11-17T23:30:00Z" },   // 23:30 → 00:30 del giorno dopo
    hci("2026-11-17T08:00:00Z", "2026-11-17T09:30:00Z", "Aula 2"),
    hci("2026-11-24T08:00:00Z", "2026-11-24T09:30:00Z", "Aula 3"),
  ]);
  assert.deepEqual(o.map((c) => [c.subject, c.room]), [["Human Computer Interaction", "Aula 2"], ["Human Computer Interaction", "Aula 3"]]);
  assert.deepEqual(orarioDaLezioni(null), []);
});

test("unisciOrario: le voci di l'università si sostituiscono, quelle scritte a mano restano", () => {
  const manuale = { id: "m1", subject: "Inglese", day: 2, start: "10:00", end: "11:00" };
  const vecchia = { id: "universita-x", subject: "Vecchia", day: 0, start: "08:00", end: "09:00", src: "universita" };
  const nuova = { id: "universita-y", subject: "Nuova", day: 3, start: "14:00", end: "16:00", src: "universita" };
  assert.deepEqual(unisciOrario([manuale, vecchia], [nuova]), [manuale, nuova]);
  assert.deepEqual(unisciOrario(null, [nuova]), [nuova]);
});
