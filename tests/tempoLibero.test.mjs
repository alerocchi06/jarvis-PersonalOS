import { test } from "node:test";
import assert from "node:assert/strict";
import { buchiLiberi, daGuardare } from "../lib/tempoLibero.js";

// 9 dicembre 2026: ora solare, Roma = UTC+1
test("i buchi di una giornata con due lezioni", () => {
  const eventi = [
    { start: "2026-12-09T08:30:00Z", end: "2026-12-09T10:00:00Z" },   // 9:30–11:00
    { start: "2026-12-09T13:00:00Z", end: "2026-12-09T15:00:00Z" },   // 14:00–16:00
    { start: "2026-12-09T00:00:00Z", end: "2026-12-10T00:00:00Z", allDay: true },   // compleanno: non occupa
  ];
  const [g] = buchiLiberi({ eventi, da: "2026-12-09", giorni: 1 });
  assert.deepEqual(g.liberi, [{ dalle: "08:00", alle: "09:30", minuti: 90 }, { dalle: "11:00", alle: "14:00", minuti: 180 }, { dalle: "16:00", alle: "22:00", minuti: 360 }]);
  assert.equal(g.minutiLiberi, 630);
  assert.match(g.giorno, /mercoledì 9 dicembre/);
});

test("eventi sovrapposti, buchi troppo corti e il tempo già passato", () => {
  const eventi = [
    { start: "2026-12-09T09:00:00Z", end: "2026-12-09T11:00:00Z" },   // 10–12
    { start: "2026-12-09T10:00:00Z", end: "2026-12-09T11:30:00Z" },   // 11–12:30, sovrapposto
    { start: "2026-12-09T12:00:00Z" },                                 // 13:00, senza fine = un'ora → 14
  ];
  const [g] = buchiLiberi({ eventi, da: "2026-12-09", giorni: 1, minimoMin: 60, adesso: Date.parse("2026-12-09T08:10:00Z") });   // sono le 9:10
  assert.deepEqual(g.liberi.map((x) => `${x.dalle}-${x.alle}`), ["14:00-22:00"], "9:15–10 e 12:30–13 sono sotto l'ora");
});

test("più giorni, un evento lungo più giorni non conta, l'ora legale", () => {
  const eventi = [{ start: "2026-12-10T08:00:00Z", end: "2026-12-12T18:00:00Z" }];   // un viaggio di tre giorni
  const r = buchiLiberi({ eventi, da: "2026-12-09", giorni: 3, minimoMin: 600 });
  assert.equal(r.length, 3);
  assert.ok(r.every((g) => g.minutiLiberi === 840), "dalle 8 alle 22 tutti liberi");
  const [estate] = buchiLiberi({ eventi: [{ start: "2026-07-01T10:00:00Z", end: "2026-07-01T11:00:00Z" }], da: "2026-07-01", giorni: 1 });   // 12–13 ora legale
  assert.deepEqual(estate.liberi.map((x) => `${x.dalle}-${x.alle}`), ["08:00-12:00", "13:00-22:00"]);
});

test("partite e gare sono da guardare, non impegni", () => {
  assert.equal(daGuardare({ title: "F1: Qualifiche — Abu Dhabi", calendar: "Jarvis" }), true);
  assert.equal(daGuardare({ title: "Inter - Roma" }), false, "allo stadio ci vai: è un impegno");
  assert.equal(daGuardare({ title: "Partita di calcetto" }), false);
  assert.equal(daGuardare({ title: "Juventus - Inter", calendar: "Serie A" }), true, "da un calendario sportivo in abbonamento");
  assert.equal(daGuardare({ title: "Prove libere", calendar: "Formula 1" }), true);
  assert.equal(daGuardare({ title: "Lezione di Analisi", calendar: "Università" }), false);
  assert.equal(daGuardare({ title: "Dentista" }), false);
});
