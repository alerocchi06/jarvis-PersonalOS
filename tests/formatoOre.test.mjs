import { test } from "node:test";
import assert from "node:assert/strict";
import { oreEMinuti, testoOre } from "../lib/formatoOre.js";

test("ore decimali in ore e minuti, come le mostra Salute", () => {
  assert.deepEqual(oreEMinuti(6.58), { h: 6, m: 35 });
  assert.deepEqual(oreEMinuti(6.9667), { h: 6, m: 58 });
  assert.deepEqual(oreEMinuti(7), { h: 7, m: 0 });
  assert.deepEqual(oreEMinuti(0.75), { h: 0, m: 45 });
});

test("il testo: ore e minuti, solo ore, solo minuti", () => {
  assert.equal(testoOre(6.58), "6 h 35 min");
  assert.equal(testoOre(7), "7 h");
  assert.equal(testoOre(0.75), "45 min");
  assert.equal(testoOre(6.9999), "7 h", "59,99 minuti non diventano '6 h 60 min'");
});

test("valori non validi", () => {
  for (const v of [null, undefined, "boh", -1, NaN]) assert.equal(testoOre(v), null, String(v));
  assert.equal(oreEMinuti("6.5").m, 30, "anche come testo numerico");
});
