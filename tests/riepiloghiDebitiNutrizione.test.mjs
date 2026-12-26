import test from "node:test";
import assert from "node:assert/strict";
import { eRichiestaDebiti, preparaRiepilogoDebiti, formattaRiepilogoDebiti } from "../lib/riepilogoDebiti.js";
import { eRichiestaNutrizioneOggi, componiRiepilogoNutrizione } from "../lib/riepilogoNutrizione.js";

test("riepilogoDebiti separa crediti e debiti, ignora saldi a zero e calcola il netto", () => {
  assert.equal(eRichiestaDebiti("/debiti"), true);
  assert.equal(eRichiestaDebiti("Chi mi deve soldi?"), true);
  assert.equal(eRichiestaDebiti("A chi devo soldi?"), true);
  assert.equal(eRichiestaDebiti("ho pagato 10 euro"), false);

  const r = preparaRiepilogoDebiti([
    { person: "Marco", balance: 25 },
    { person: "Luca", balance: -10.5 },
    { person: "Anna", balance: 0 },
  ]);
  assert.equal(r.tiDevono.length, 1);
  assert.equal(r.devi.length, 1);
  assert.equal(r.netto, 14.5);

  const txt = formattaRiepilogoDebiti(r);
  assert.ok(txt.includes("Marco"));
  assert.ok(txt.includes("Luca"));
  assert.equal(txt.includes("Anna"), false);
  assert.ok(txt.includes("+14,5 €"));
});

test("riepilogoNutrizione calcola kcal, macro, rimanenti e pasti di oggi", () => {
  assert.equal(eRichiestaNutrizioneOggi("/calorie"), true);
  assert.equal(eRichiestaNutrizioneOggi("Quante calorie ho mangiato oggi?"), true);
  assert.equal(eRichiestaNutrizioneOggi("ho mangiato una mela"), false);

  const txt = componiRiepilogoNutrizione({
    dailyLog: {
      meals: [
        { name: "Colazione avena", calories: 420, protein: 25, carbs: 55, fat: 10 },
        { name: "Pasta al pollo", calories: 780, protein: 48, carbs: 90, fat: 20 },
      ],
    },
    calorieGoal: 2200,
  });
  assert.ok(txt.includes("1200 / 2200 kcal"));
  assert.ok(txt.includes("mancano 1000 kcal"));
  assert.ok(txt.includes("73g proteine"));
  assert.ok(txt.includes("Pasta al pollo"));
});
