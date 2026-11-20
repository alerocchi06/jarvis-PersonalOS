import { test } from "node:test";
import assert from "node:assert/strict";
import { proponiGiornata, hhmm } from "../lib/pianoGiornata.js";

const min = (h, m = 0) => h * 60 + m;

test("hhmm", () => {
  assert.equal(hhmm(min(9, 5)), "09:05");
  assert.equal(hhmm(min(15, 30)), "15:30");
});

test("i task entrano nei buchi, dopo adesso, senza toccare gli impegni e con una pausa", () => {
  const impegni = [{ daMin: min(10), aMin: min(11) }, { daMin: min(12, 30), aMin: min(14) }];
  const r = proponiGiornata({
    adessoMin: min(9, 2),
    occupati: impegni,
    task: [{ id: "a", titolo: "Studiare", minuti: 60 }, { id: "b", titolo: "Chiamare", minuti: 15 }, { id: "c", titolo: "Mail", minuti: 30 }],
  });
  // adesso 9:02 → 9:05; il primo buco (fino alle 10, con la pausa prima) non basta per 60 minuti: Studiare va dopo le 11
  assert.equal(r.blocchi.find((b) => b.id === "a").da, "11:10");
  assert.equal(r.blocchi.find((b) => b.id === "b").da, "09:05");
  for (const x of r.blocchi) for (const imp of impegni) assert.ok(x.aMin <= imp.daMin || x.daMin >= imp.aMin, `${x.id} si sovrappone`);
  assert.equal(r.fuori.length, 0);
});

test("un task che non entra resta fuori e lo si dice", () => {
  const r = proponiGiornata({ adessoMin: min(19), occupati: [{ daMin: min(19, 30), aMin: min(20, 50) }], task: [{ id: "x", titolo: "Lungo", minuti: 120 }, { id: "y", titolo: "Breve", minuti: 15 }] });
  assert.deepEqual(r.fuori.map((t) => t.id), ["x"]);
  assert.equal(r.blocchi[0].id, "y");
});

test("senza durata si usano 30 minuti; due task di fila hanno la pausa in mezzo", () => {
  const r = proponiGiornata({ adessoMin: min(8), task: [{ id: "a", titolo: "A" }, { id: "b", titolo: "B" }] });
  assert.equal(r.blocchi[0].da, "08:00");
  assert.equal(r.blocchi[0].a, "08:30");
  assert.equal(r.blocchi[1].da, "08:40");
});

test("un impegno senza fine vale un'ora; niente da pianificare = niente blocchi", () => {
  const r = proponiGiornata({ adessoMin: min(8), occupati: [{ daMin: min(8, 30) }], task: [{ id: "a", titolo: "A", minuti: 30 }] });
  assert.ok(r.blocchi[0].daMin >= min(9, 40), r.blocchi[0].da);
  assert.deepEqual(proponiGiornata({ adessoMin: min(8) }), { blocchi: [], fuori: [] });
});
