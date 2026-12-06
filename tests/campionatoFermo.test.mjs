import test from "node:test";
import assert from "node:assert/strict";
import { campionatoFermo, PAUSA_F1, PAUSA_CALCIO } from "../lib/f1Stagione.js";

test("F1 finita a dicembre: nascosta; torna a un mese dalla prima gara", () => {
  assert.equal(campionatoFermo({ next: null, last: {} }, "2026-12-07", PAUSA_F1), true);
  assert.equal(campionatoFermo({ next: { date: "2027-03-07" } }, "2026-12-07", PAUSA_F1), true);
  assert.equal(campionatoFermo({ next: { date: "2027-03-07" } }, "2027-02-10", PAUSA_F1), false);
});
test("a campionato in corso o senza dati si vede", () => {
  assert.equal(campionatoFermo({ next: { date: "2026-12-13" }, last: {} }, "2026-12-07", PAUSA_CALCIO), false);
  assert.equal(campionatoFermo(null, "2026-12-07", PAUSA_F1), false);
  assert.equal(campionatoFermo({ next: null, last: {} }, "2026-12-07", PAUSA_CALCIO), false);
});
