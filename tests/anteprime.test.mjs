import { test } from "node:test";
import assert from "node:assert/strict";
import { quandoCorto, anteprimaPartita, anteprimaGara, anteprimaAbitudini } from "../lib/anteprime.js";

test("quando, detto corto", () => {
  assert.equal(quandoCorto("2026-12-06", "2026-12-06"), "oggi");
  assert.equal(quandoCorto("2026-12-07", "2026-12-06"), "domani");
  assert.equal(quandoCorto("2026-12-09", "2026-12-06"), "mer");
  assert.equal(quandoCorto("2026-12-20", "2026-12-06"), "20 dic");
  assert.equal(quandoCorto("2026-12-01", "2026-12-06"), "");
  assert.equal(quandoCorto(null, "2026-12-06"), "");
});

test("le anteprime di sport, F1 e abitudini", () => {
  assert.equal(anteprimaPartita({ home: "Inter", away: "Atalanta", date: "2026-12-09" }, "2026-12-06"), "Inter–Atalanta · mer");
  assert.equal(anteprimaPartita(null, "2026-12-06"), "");
  assert.equal(anteprimaGara({ name: "Abu Dhabi Grand Prix", date: "2026-12-06" }, "2026-12-06"), "Abu Dhabi · oggi");
  assert.equal(anteprimaGara({ name: "Gran Premio d'Italia", date: "2026-12-07" }, "2026-12-06"), "Italia · domani");
  assert.equal(anteprimaGara({}, "2026-12-06"), "");
  assert.equal(anteprimaAbitudini(2, 5), "2 su 5 oggi");
  assert.equal(anteprimaAbitudini(5, 5), "Tutte fatte");
  assert.equal(anteprimaAbitudini(0, 0), "");
});
