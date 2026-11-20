import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseIncarichi } from "../lib/incarichiFrase.js";

test("frase degli incarichi", () => {
  assert.equal(fraseIncarichi({ osservati: 2, inAttesa: 1 }), "1 bozza aspetta il tuo via libera. Tengo d'occhio 2 cose.");
  assert.equal(fraseIncarichi({ osservati: 1, inAttesa: 3 }), "3 bozze aspettano il tuo via libera. Tengo d'occhio 1 cosa.");
  assert.equal(fraseIncarichi({}), "Per ora non tengo d'occhio niente.");
});
