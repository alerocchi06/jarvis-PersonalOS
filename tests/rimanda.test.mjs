import { test } from "node:test";
import assert from "node:assert/strict";
import { giornoDi, conGiorno, etichetteVisibili, fasciaEffettiva, fasciaPer, giorniProposti } from "../lib/rimanda.js";

test("il giorno sta in un'etichetta e si sostituisce senza toccare le altre", () => {
  const tags = conGiorno(["casa", "giorno:2026-12-01"], "2026-12-05");
  assert.deepEqual(tags, ["casa", "giorno:2026-12-05"]);
  assert.equal(giornoDi({ tags }), "2026-12-05");
  assert.deepEqual(etichetteVisibili(tags), ["casa"]);
  assert.deepEqual(conGiorno(tags, null), ["casa"]);
  assert.equal(giornoDi({ tags: ["giorno:boh"] }), null);
});

test("la fascia vera: il giorno arriva → oggi, passa → in ritardo; i completati e i Pensieri non cambiano", () => {
  const t = { fascia: "questa-settimana", tags: ["giorno:2026-12-05"] };
  assert.equal(fasciaEffettiva(t, "2026-12-03"), "questa-settimana");
  assert.equal(fasciaEffettiva(t, "2026-12-05"), "oggi");
  assert.equal(fasciaEffettiva(t, "2026-12-07"), "in-ritardo");
  assert.equal(fasciaEffettiva({ ...t, completedAt: "x" }, "2026-12-07"), "questa-settimana");
  assert.equal(fasciaEffettiva({ ...t, fascia: "idea" }, "2026-12-07"), "idea");
  assert.equal(fasciaEffettiva({ fascia: "oggi" }, "2026-12-07"), "oggi", "senza giorno resta com'è");
  assert.equal(fasciaEffettiva({ fascia: "oggi", tags: ["giorno:2026-12-20"] }, "2026-12-03"), "più-avanti", "rimandato lontano ma salvato in oggi");
  assert.equal(fasciaPer("2026-12-09", "2026-12-03"), "questa-settimana");
  assert.equal(fasciaPer("2026-12-10", "2026-12-03"), "più-avanti");
});

test("i prossimi sette giorni con il loro carico; il più libero è segnato", () => {
  const eventi = [
    { start: "2026-12-04T08:00:00.000Z", end: "2026-12-04T12:00:00.000Z" },   // domani: 4 ore
    { start: "2026-12-05T09:00:00.000Z", end: "2026-12-05T10:00:00.000Z" },   // sabato: 1 ora
    { start: "2026-12-06T00:00:00.000Z", end: "2026-12-07T00:00:00.000Z", allDay: true },   // tutto il giorno: non conta
    { start: "2026-12-07T09:00:00.000Z", end: "2026-12-08T17:00:00.000Z" },   // più di 20 ore: come tutto il giorno
    { start: "2026-12-04T21:00:00.000Z", end: "2026-12-05T01:00:00.000Z" },   // a cavallo della mezzanotte (22–02 a Roma): 2 ore il 4 e 2 il 5
  ];
  const tasks = [{ tags: ["giorno:2026-12-06"] }, { tags: ["giorno:2026-12-06"] }, { tags: ["giorno:2026-12-06"], completedAt: "x" }];
  const g = giorniProposti({ eventi, tasks, oggi: "2026-12-03", n: 4 });
  assert.deepEqual(g.map((r) => [r.data, r.ore, r.task]), [["2026-12-04", 6, 0], ["2026-12-05", 3, 0], ["2026-12-06", 0, 2], ["2026-12-07", 0, 0]]);
  assert.deepEqual(g.filter((r) => r.meno).map((r) => r.data), ["2026-12-07"]);
});

test("Rimanda: un impegno senza ora di fine pesa un'ora (non zero)", () => {
  const r = giorniProposti({ oggi: "2026-12-05", n: 2, eventi: [{ start: "2026-12-06T09:00:00Z" }] });
  assert.equal(r[0].ore, 1);
});
