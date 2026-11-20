import { test } from "node:test";
import assert from "node:assert/strict";
import { righeBudget, testoBudget } from "../lib/budget.js";

const mese = [{ category: "🍽 Fuori casa", total: 130 }, { category: "🛒 Spesa", total: 60 }, { category: "🎮 Svago", total: 20 }];

test("stato di ogni categoria rispetto al suo tetto", () => {
  const { conBudget } = righeBudget(mese, { "🍽 Fuori casa": 120, "🛒 Spesa": 100, "🎮 Svago": 100 });
  const per = Object.fromEntries(conBudget.map((r) => [r.categoria, r]));
  assert.equal(per["🍽 Fuori casa"].stato, "sforato");
  assert.equal(per["🍽 Fuori casa"].resta, -10);
  assert.equal(per["🛒 Spesa"].stato, "ok");
  assert.equal(per["🎮 Svago"].stato, "ok");
  const vicino = righeBudget([{ category: "🛒 Spesa", total: 85 }], { "🛒 Spesa": 100 }).conBudget[0];
  assert.equal(vicino.stato, "attenzione");
});

test("ordine: dalla più vicina al tetto; le altre restano a parte", () => {
  const { conBudget, senza } = righeBudget(mese, { "🍽 Fuori casa": 120, "🛒 Spesa": 100 });
  assert.deepEqual(conBudget.map((r) => r.categoria), ["🍽 Fuori casa", "🛒 Spesa"]);
  assert.deepEqual(senza.map((c) => c.category), ["🎮 Svago"]);
});

test("una categoria con tetto ma senza spese questo mese compare a zero", () => {
  const { conBudget } = righeBudget([], { "🚗 Trasporti": 50 });
  assert.equal(conBudget[0].speso, 0);
  assert.equal(conBudget[0].stato, "ok");
  assert.equal(conBudget[0].resta, 50);
});

test("tetti non validi si ignorano e il testo dice resta o sforato", () => {
  assert.equal(righeBudget(mese, { "🛒 Spesa": 0, "🎮 Svago": "abc", "🍽 Fuori casa": null }).conBudget.length, 0);
  assert.equal(righeBudget(mese, null).conBudget.length, 0);
  assert.equal(testoBudget({ resta: 30 }), "resta € 30");
  assert.equal(testoBudget({ resta: -12 }), "sforato di € 12");
});
