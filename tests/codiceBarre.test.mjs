import { test } from "node:test";
import assert from "node:assert/strict";
import { pulisciCodice, estraiProdottoOFF, scalaPerGrammi, preparaPastiCopiati } from "../lib/codiceBarre.js";

test("pulisciCodice: accetta EAN-8/EAN-13 con spazi o trattini e rifiuta input sporchi", () => {
  assert.equal(pulisciCodice("8000500310427"), "8000500310427");
  assert.equal(pulisciCodice(" 8000-500 310427 "), "8000500310427");
  assert.equal(pulisciCodice("12345678"), "12345678");
  assert.equal(pulisciCodice("12345"), null);
  assert.equal(pulisciCodice("8000500310427/../etc"), null);
  assert.equal(pulisciCodice(""), null);
  assert.equal(pulisciCodice(null), null);
});

test("estraiProdottoOFF: estrae valori e scala per porzione o grammi scelti", () => {
  const payload = {
    status: 1,
    product: {
      product_name_it: "Yogurt greco 0%",
      brands: "Fage, Altro",
      serving_quantity: 170,
      nutriments: {
        "energy-kcal_100g": 54,
        proteins_100g: 10.3,
        carbohydrates_100g: 3,
        fat_100g: 0,
      },
    },
  };
  const p = estraiProdottoOFF(payload);
  assert.equal(p.name, "Yogurt greco 0% (Fage)");
  assert.equal(p.defaultGrams, 170);
  assert.equal(p.grammi, 170);
  assert.equal(p.calories, 92);
  assert.equal(p.protein, 17.5);
  assert.equal(p.carbs, 5.1);
  assert.equal(p.fat, 0);

  const p100 = scalaPerGrammi(p.per100g, 100);
  assert.equal(p100.calories, 54);
  assert.equal(p100.protein, 10.3);
});

test("estraiProdottoOFF: prodotto assente o senza nutriments restituisce null", () => {
  assert.equal(estraiProdottoOFF({ status: 0 }), null);
  assert.equal(estraiProdottoOFF(null), null);
  assert.equal(estraiProdottoOFF({ status: 1, product: { product_name: "Acqua", nutriments: {} } }), null);
});

test("preparaPastiCopiati: copia da ieri senza duplicare pasti già registrati oggi", () => {
  let n = 0;
  const ieri = [
    { id: "old-1", name: "Latte e avena", calories: 380, protein: 16, carbs: 58, fat: 8, dietMealKey: "colazione" },
    { id: "old-2", name: "Pasta al pomodoro", calories: 520, protein: 18, carbs: 88, fat: 10 },
  ];
  const oggi = [{ id: "cur-1", name: "latte e avena", calories: 380 }];
  const copiati = preparaPastiCopiati(ieri, oggi, { nowIso: "2026-12-11T12:00:00Z", newId: () => `new-${++n}` });
  assert.equal(copiati.length, 1);
  assert.equal(copiati[0].id, "new-1");
  assert.equal(copiati[0].name, "Pasta al pomodoro");
  assert.equal(copiati[0].calories, 520);
  assert.deepEqual(preparaPastiCopiati([], oggi), []);
});
