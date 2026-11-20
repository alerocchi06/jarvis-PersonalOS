import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseCorpo, andamento } from "../lib/corpoFrase.js";

test("la frase parla solo di cibo: le abitudini non ci sono più (peso e passi stanno nei riquadri)", () => {
  assert.equal(fraseCorpo({ kcal: 1280, obiettivoKcal: 1450, pasti: 3 }), "Oggi sei a 1280 kcal su 1450.");
  assert.equal(fraseCorpo({ kcal: 1280, obiettivoKcal: 1450, pasti: 3, abitudiniFatte: 3, abitudiniTotali: 5 }), "Oggi sei a 1280 kcal su 1450.");
});

test("senza pasti, senza obiettivo", () => {
  assert.match(fraseCorpo({}), /^Oggi non hai ancora registrato pasti\.$/);
  assert.equal(fraseCorpo({ kcal: 900, pasti: 2 }), "Oggi hai mangiato 900 kcal.");
  assert.doesNotMatch(fraseCorpo({ pasti: 0, abitudiniFatte: 5, abitudiniTotali: 5 }), /bitudin/);
});

test("l'andamento: ultimo valore e distacco dal primo", () => {
  assert.deepEqual(andamento([77, 76.8, 76.4]), { ultimo: 76.4, variazione: -0.6 });
  assert.deepEqual(andamento([80]), { ultimo: 80, variazione: null });
  assert.deepEqual(andamento([]), { ultimo: null, variazione: null });
  assert.deepEqual(andamento([null, 5, undefined, 7]), { ultimo: 7, variazione: 2 });
});
