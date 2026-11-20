import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseSoldi, sommaTipo } from "../lib/soldiFrase.js";

test("frase: direzione del patrimonio e delle spese, senza ripetere le cifre dei riquadri", () => {
  assert.equal(fraseSoldi({ patrimonio: 12340, precedente: 12130, speseMese: 300, mesePrima: 400 }), "Il patrimonio è cresciuto (+1,7%) e stai spendendo meno del mese scorso.");
  assert.equal(fraseSoldi({ patrimonio: 11000, precedente: 12000, speseMese: 500, mesePrima: 400 }), "Il patrimonio è sceso (−8,3%) e stai spendendo più del mese scorso.");
  assert.equal(fraseSoldi({ patrimonio: 1000, precedente: 1000 }), "Il patrimonio è fermo.");
  assert.equal(fraseSoldi({ patrimonio: 1000 }), "Il patrimonio è fermo.");
  assert.equal(fraseSoldi({}), "Non c'è ancora un'istantanea del patrimonio.");
});
test("somma per tipo", () => {
  assert.equal(sommaTipo([{ type: "liquidita", value: 100 }, { type: "liquidita", value: 50 }, { type: "investito", value: 9 }], "liquidita"), 150);
  assert.equal(sommaTipo(null, "liquidita"), 0);
});
