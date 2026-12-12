import { test } from "node:test";
import assert from "node:assert/strict";
import { eventiUniversita, senzaLezioniDoppie } from "../lib/calendarioUni.js";

const uni = {
  schedule: [
    { id: "a", subject: "Geometria", day: 0, start: "08:30", end: "10:00", room: "7T" },   // lunedì
    { id: "b", subject: "Fisica", day: 2, start: "14:30", end: "16:00" },                   // mercoledì
    { subject: "rotta", day: 9, start: "x", end: "y" },
  ],
  scheduleFrom: "2027-03-01",
  scheduleTo: "2027-03-12",
  exams: [
    { id: "e1", subject: "Analisi I", date: "2027-01-27", time: "09:00", location: "1P", topics: [] },
    { id: "e2", subject: "Algebra", date: "2027-02-10", time: null },
    { id: "e3", subject: "Lontano", date: "2027-09-01" },
  ],
};

test("le lezioni si ripetono ogni settimana solo dentro le date dei corsi", () => {
  const ev = eventiUniversita(uni, { da: "2027-02-20", a: "2027-03-31", oggi: "2027-02-20" });
  const lezioni = ev.filter((e) => e.kind === "lezione");
  assert.equal(lezioni.length, 4, "due settimane × due lezioni");
  assert.equal(lezioni[0].title, "Geometria");
  assert.equal(lezioni[0].start, "2027-03-01T07:30:00.000Z");   // 8:30 a Roma, inverno
  assert.equal(lezioni[0].location, "aula 7T");
  assert.equal(lezioni[0].calendar, "Università");
  assert.ok(lezioni.every((e) => e.start.slice(0, 10) <= "2027-03-12"));
});

test("gli esami: con l'ora durano due ore, senza ora tutto il giorno, fuori finestra no", () => {
  const ev = eventiUniversita(uni, { da: "2027-01-01", a: "2027-02-28", oggi: "2027-01-01" }).filter((e) => e.kind === "esame");
  assert.deepEqual(ev.map((e) => e.title), ["Esame: Analisi I", "Esame: Algebra"]);
  assert.equal(ev[0].end, "2027-01-27T10:00:00.000Z");
  assert.equal(ev[1].allDay, true);
  assert.equal(ev[1].start, "2027-02-09T23:00:00.000Z");
});

test("senza date dei corsi l'orario si mostra solo da una settimana fa a due settimane avanti", () => {
  const ev = eventiUniversita({ schedule: uni.schedule }, { da: "2027-01-01", a: "2027-06-30", oggi: "2027-04-07" });
  const giorni = ev.map((e) => e.start.slice(0, 10));
  assert.ok(giorni.every((g) => g >= "2027-03-31" && g <= "2027-04-21"), giorni.join(","));
  assert.equal(ev.length, 7, "3 lunedì + 4 mercoledì");
});

test("una lezione già presente da un altro calendario non si raddoppia; gli esami restano", () => {
  const ev = eventiUniversita(uni, { da: "2027-03-01", a: "2027-03-01", oggi: "2027-03-01" });
  const altri = [{ title: "GEOMETRIA (lezione)", start: "2027-03-01T07:30:00.000Z" }];
  assert.equal(senzaLezioniDoppie(ev, altri).length, 0);
  assert.equal(senzaLezioniDoppie(ev, [{ title: "Altro", start: "2027-03-01T07:30:00.000Z" }]).length, 1);
});

import { eventiCompleanni, senzaCompleanniDoppi } from "../lib/calendarioUni.js";

test("compleanni: ogni anno nella finestra, il 29 febbraio diventa 28 negli anni normali, niente doppioni", () => {
  const persone = [{ name: "Marco", birthday: "2001-12-10" }, { name: "Giulia", birthday: "2004-02-29" }, { name: "Senza" }];
  const ev = eventiCompleanni(persone, { da: "2026-11-01", a: "2027-03-01" });
  assert.deepEqual(ev.map((e) => [e.title, e.start]), [
    ["🎂 Compleanno di Marco", "2026-12-09T23:00:00.000Z"],
    ["🎂 Compleanno di Giulia", "2027-02-27T23:00:00.000Z"],
  ]);
  assert.ok(ev.every((e) => e.allDay && !e.id));
  const doppio = [{ title: "Compleanno Marco", start: "2026-12-10T00:00:00.000Z" }];
  assert.deepEqual(senzaCompleanniDoppi(ev, doppio).map((e) => e.title), ["🎂 Compleanno di Giulia"]);
});

// "La tua giornata" disegna le lezioni dall'orario: la stessa lezione arrivata anche dal calendario non va mostrata (7 dic, foto: Analisi1 due volte).
test("la copia di una lezione fra gli impegni sparisce; il resto resta", async () => {
  const { senzaCopieDiLezione } = await import("../lib/calendarioUni.js");
  const lezioni = [{ subject: "Analisi1", start: new Date("2027-03-01T07:30:00.000Z") }];
  const eventi = [
    { title: "Analisi1", start: "2027-03-01T07:30:00.000Z", kind: "lezione" },
    { title: "ANALISI 1 (aula 4)", start: "2027-03-01T07:30:00+00:00" },
    { title: "Esame: Analisi1", start: "2027-03-01T07:30:00.000Z", kind: "esame" },
    { title: "Analisi1", start: "2027-03-01T13:00:00.000Z" },
    { title: "Dentista", start: "2027-03-01T07:30:00.000Z" },
  ];
  assert.deepEqual(senzaCopieDiLezione(eventi, lezioni).map((e) => e.title), ["Esame: Analisi1", "Analisi1", "Dentista"]);
  assert.equal(senzaCopieDiLezione(eventi, []).length, 5);
});
