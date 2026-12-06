import test from "node:test";
import assert from "node:assert/strict";
import { oreImpegnate } from "../lib/oreImpegnate.js";
const g = new Date(2026, 11, 7);
const ev = (h1, h2, giorno2 = 7) => ({ start: new Date(2026, 11, 7, h1).toISOString(), end: new Date(2026, 11, giorno2, h2).toISOString() });

test("le sovrapposizioni contano una volta sola", () => {
  assert.equal(oreImpegnate([ev(12, 18), ev(14, 17), ev(9, 10)], g), 7);
});
test("un impegno che dura fino a domani conta solo fino a mezzanotte", () => {
  assert.equal(oreImpegnate([ev(22, 23, 8)], g), 2);
});
test("tutto il giorno e senza fine non contano", () => {
  assert.equal(oreImpegnate([{ ...ev(0, 0, 8), allDay: true }, { start: ev(9, 10).start }], g), 0);
});
