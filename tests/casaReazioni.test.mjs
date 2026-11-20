import { test } from "node:test";
import assert from "node:assert/strict";
import { reazioniCasa } from "../lib/casaReazioni.js";

test("un task chiuso fa festa all'ufficio, un pasto o un'abitudine all'ospedale", () => {
  const base = { taskFatti: 1, pasti: 2, abitudiniFatte: 3 };
  assert.deepEqual(reazioniCasa(base, { ...base, taskFatti: 2 }), ["pianificatore"]);
  assert.deepEqual(reazioniCasa(base, { ...base, pasti: 3 }), ["salute"]);
  assert.deepEqual(reazioniCasa(base, { ...base, abitudiniFatte: 4 }), ["salute"]);
  assert.deepEqual(reazioniCasa(base, { taskFatti: 2, pasti: 3, abitudiniFatte: 4 }), ["pianificatore", "salute"]);
});

test("un esercizio segnato in palestra fa festa al campo", () => {
  const base = { taskFatti: 1, pasti: 2, abitudiniFatte: 3, allenamenti: 0 };
  assert.deepEqual(reazioniCasa(base, { ...base, allenamenti: 1 }), ["sport"]);
  assert.deepEqual(reazioniCasa(base, { ...base, allenamenti: 0 }), []);
});

test("niente festa alla prima lettura, se non cambia nulla o se i numeri scendono", () => {
  const base = { taskFatti: 1, pasti: 2, abitudiniFatte: 3 };
  assert.deepEqual(reazioniCasa(null, base), []);
  assert.deepEqual(reazioniCasa(base, base), []);
  assert.deepEqual(reazioniCasa(base, { taskFatti: 0, pasti: 1, abitudiniFatte: 2 }), []);
  assert.deepEqual(reazioniCasa(base, {}), []);
});
