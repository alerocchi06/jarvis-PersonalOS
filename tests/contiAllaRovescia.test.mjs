import { test } from "node:test";
import assert from "node:assert/strict";
import { prossimiTraguardi, quandoBreve } from "../lib/contiAllaRovescia.js";

test("esami, viaggi ed eventi con biglietto, dal più vicino, al massimo tre", () => {
  const t = prossimiTraguardi({
    esami: [{ subject: "Analisi1", date: "2027-01-18" }, { subject: "Passato", date: "2026-11-01" }, { subject: "Lontano", date: "2027-12-01" }],
    viaggi: [{ destination: "Roma", dateFrom: "2026-12-15", dateTo: "2026-12-20" }, { destination: "senza data" }],
    eventi: [
      { title: "Inter - Juventus", start: "2026-12-07T18:45:00.000Z", documentsCount: 1 },
      { title: "Dentista", start: "2026-12-05T09:00:00.000Z", documentsCount: 0 },
      { title: "Analisi1", start: "2026-12-04T09:00:00.000Z", documentsCount: 0, calendar: "Università" },
      { title: "Concerto", start: "2027-01-10T20:00:00.000Z", documentsCount: 2 },
    ],
  }, "2026-12-03");
  assert.deepEqual(t.map((x) => [x.titolo, x.tipo, x.giorni]), [["Inter - Juventus", "evento", 4], ["Roma", "viaggio", 12], ["Concerto", "evento", 38]]);
});

test("un evento a tarda sera conta nel giorno di Roma, non in quello UTC", () => {
  const [t] = prossimiTraguardi({ eventi: [{ title: "Partita", start: "2026-12-03T23:30:00.000Z", documentsCount: 1 }] }, "2026-12-03");
  assert.equal(t.giorni, 1, "00:30 del 4 a Roma");
});

test("oggi, domani, tra n giorni", () => {
  assert.equal(quandoBreve(0), "oggi");
  assert.equal(quandoBreve(1), "domani");
  assert.equal(quandoBreve(9), "tra 9 g");
  assert.deepEqual(prossimiTraguardi({}, "2026-12-03"), []);
});
