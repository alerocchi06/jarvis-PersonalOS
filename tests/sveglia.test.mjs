import { test } from "node:test";
import assert from "node:assert/strict";
import { comandoSveglia } from "../lib/sveglia.js";

test("'Ehi Jarvis' (la frase che l'app suggerisce) sveglia davvero", () => {
  assert.equal(comandoSveglia("Ehi Jarvis compra il latte"), "compra il latte");
  assert.equal(comandoSveglia("hey giarvis, che ho oggi"), "che ho oggi");
  assert.equal(comandoSveglia("ei jarvis"), "");
  assert.equal(comandoSveglia("ho visto Jarvis al cinema"), null);
});

test("ogni app risponde al suo nome", () => {
  assert.equal(comandoSveglia("Ehi Profilo3 ricordami il pane", "Profilo3"), "ricordami il pane");
  assert.equal(comandoSveglia("ok edit, acqua", "Profilo2"), "acqua");
  assert.equal(comandoSveglia("Ehi Jarvis ciao", "Profilo3"), null);
});
