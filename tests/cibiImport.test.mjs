import { test } from "node:test";
import assert from "node:assert/strict";
import { totaliDaSalute, unisciTotaleYazio, percentualeGrasso } from "../lib/cibiImport.js";

test("totaliDaSalute: numeri anche come testo; senza calorie valide niente", () => {
  assert.deepEqual(totaliDaSalute({ kcal: "1850 kcal", protein: "92,5", carbs: 210, fat: "60" }), { calories: 1850, protein: 92.5, carbs: 210, fat: 60 });
  assert.equal(totaliDaSalute({ kcal: "" }), null);
  assert.equal(totaliDaSalute({ kcal: 0 }), null);
  assert.equal(totaliDaSalute({ kcal: 99999 }), null);
  assert.deepEqual(totaliDaSalute({ kcal: 500, protein: "boh" }), { calories: 500, protein: 0, carbs: 0, fat: 0 });
});

test("unisciTotaleYazio: un solo pasto Yazio, sostituito a ogni invio; i pasti a mano restano", () => {
  const manuale = { id: "a", time: "2026-11-13T08:00:00.000Z", name: "Caffè", calories: 20, protein: 0, carbs: 0, fat: 0 };
  const t1 = totaliDaSalute({ kcal: 900, protein: 50, carbs: 100, fat: 30 });
  const r1 = unisciTotaleYazio([manuale], t1, "2026-11-13T12:00:00.000Z");
  assert.equal(r1.cambiato, true);
  assert.equal(r1.meals.length, 2);
  const t2 = totaliDaSalute({ kcal: 1400, protein: 80, carbs: 150, fat: 45 });
  const r2 = unisciTotaleYazio(r1.meals, t2, "2026-11-13T18:00:00.000Z");
  assert.equal(r2.meals.length, 2);
  assert.equal(r2.meals.find((m) => m.src === "yazio").calories, 1400);
  assert.equal(r2.meals.find((m) => m.src === "yazio").time, "2026-11-13T12:00:00.000Z"); // l'ora del primo invio resta
  const r3 = unisciTotaleYazio(r2.meals, t2, "2026-11-13T19:00:00.000Z");
  assert.equal(r3.cambiato, false);
});

test("percentualeGrasso: frazione o percentuale", () => {
  assert.equal(percentualeGrasso("0,225"), 22.5);
  assert.equal(percentualeGrasso(22.5), 22.5);
  assert.equal(percentualeGrasso("22.5 %"), 22.5);
  assert.equal(percentualeGrasso(0), null);
  assert.equal(percentualeGrasso(150), null);
});
