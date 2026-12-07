import test from "node:test";
import assert from "node:assert/strict";
import { unoAlGiorno } from "../lib/unoAlGiorno.js";

test("resta l'ultimo valore di ogni giorno, in ordine", () => {
  const r = unoAlGiorno([
    { date: "2026-12-02T09:00:00Z", value: 5 },
    { date: "2026-12-01T18:00:00Z", value: 3 },
    { date: "2026-12-01T08:00:00Z", value: 1 },
  ]);
  assert.deepEqual(r.map((p) => p.value), [3, 5]);
});
