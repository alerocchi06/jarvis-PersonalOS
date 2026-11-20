import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseTask } from "../lib/taskFrase.js";

test("dice cosa viene per primo e quante ne hai chiuse", () => {
  assert.equal(fraseTask({ oggi: ["Chiamare Marco", "B", "C"], chiusiOggi: 2, aperti: 9 }), "Per oggi: Chiamare Marco e altre 2. Ne hai chiuse 2.");
  assert.equal(fraseTask({ oggi: ["Solo uno"], chiusiOggi: 1, aperti: 3 }), "Per oggi: Solo uno. Ne hai chiusa 1.");
});
test("niente per oggi / niente in sospeso", () => {
  assert.equal(fraseTask({ oggi: [], aperti: 4 }), "Per oggi non hai niente in programma.");
  assert.equal(fraseTask({ oggi: [], aperti: 0 }), "Non hai niente in sospeso.");
});
test("titolo lungo accorciato", () => {
  assert.match(fraseTask({ oggi: ["x".repeat(90)] }), /^Per oggi: x{69}…\.$/);
});
