import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriaDi, oreVere, leggiObiettivi, scriviObiettivi, righeBilancio } from "../lib/bilancioOre.js";

test("la categoria viene dalle parole del titolo", () => {
  assert.equal(categoriaDi("Lezione di Analisi 1"), "studio");
  assert.equal(categoriaDi("Palestra"), "sport");
  assert.equal(categoriaDi("Cena con Marco e Giulia"), "amici");
  assert.equal(categoriaDi("F1 Abu Dhabi · Race"), "svago");
  assert.equal(categoriaDi("Dentista"), "altro");
});

test("si conta solo il tempo certo: impegni passati con orario e task chiusi con una durata", () => {
  const adesso = Date.parse("2026-12-05T18:00:00Z");
  const ore = oreVere({
    da: "2026-11-30", a: "2026-12-06", adessoMs: adesso,
    eventi: [
      { title: "Lezione di Fisica", start: "2026-12-01T08:00:00Z", end: "2026-12-01T10:00:00Z" },
      { title: "Lezione di Fisica", start: "2026-12-01T08:00:00Z", end: "2026-12-01T10:00:00Z" },   // doppione: una volta
      { title: "Palestra", start: "2026-12-05T17:00:00Z", end: "2026-12-05T19:00:00Z" },          // in corso: fino ad adesso
      { title: "Palestra", start: "2026-12-06T17:00:00Z", end: "2026-12-06T18:00:00Z" },          // futura: no
      { title: "Compleanno", start: "2026-12-02T00:00:00Z", end: "2026-12-03T00:00:00Z", allDay: true },
      { title: "Lezione", start: "2026-11-25T08:00:00Z", end: "2026-11-25T10:00:00Z" },           // fuori settimana
    ],
    tasks: [
      { title: "Ripassare cinematica", completedAt: "2026-12-04T15:00:00Z", note: "⏱ stima: 60min · reale: 90min" },
      { title: "Ripassare ottica", completedAt: "2026-12-04T16:00:00Z", note: "⏱ stima: 30min" },
      { title: "Studiare senza durata", completedAt: "2026-12-04T17:00:00Z", note: "" },
    ],
  });
  assert.equal(ore.studio, 4, "2 h di lezione + 1,5 h reali + 0,5 h stimate");
  assert.equal(ore.sport, 1, "la palestra in corso conta fino ad adesso");
  assert.equal(ore.amici, 0);
});

test("ore volute: si leggono, si scrivono e si confrontano", () => {
  const ob = leggiObiettivi("studio=20; sport=4,5; amici=xx; boh=3");
  assert.deepEqual(ob, { studio: 20, sport: 4.5 });
  assert.equal(scriviObiettivi(ob), "studio=20;sport=4.5");
  const righe = righeBilancio(ob, { studio: 10, svago: 3, sport: 0 });
  assert.deepEqual(righe.map((r) => [r.categoria, r.volute, r.vere, r.perc]), [["studio", 20, 10, 50], ["sport", 4.5, 0, 0], ["svago", null, 3, null]]);
});
