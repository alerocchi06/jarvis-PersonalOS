import { test } from "node:test";
import assert from "node:assert/strict";
import { compilaDiario } from "../lib/diario.js";

const abitudini = [{ id: "acqua", name: "Acqua", type: "counter", goal: 8 }, { id: "palestra", name: "Palestra", type: "boolean" }];

test("un giorno pieno: pasti, spese, task, abitudini e corpo in ordine", () => {
  const d = compilaDiario({
    data: "2026-10-12",
    log: {
      meals: [{ name: "Pasta", calories: 650 }, { name: "Insalata", calories: 200 }],
      habits: { acqua: 8, palestra: false },
      health: { weight: 76.4, steps: 7200, sleepHours: 6.5, mood: 4, workouts: [{ exercise: "Panca", sets: 3, reps: 8, weight: 60 }], watchWorkouts: [{ tipo: "Corsa", minuti: 30 }] },
    },
    spese: [{ description: "caffè", amount: 1.5 }, { description: "libro", amount: 18 }],
    tasks: [{ title: "Chiamare Marco" }],
    abitudini,
  });
  assert.equal(d.vuoto, false);
  assert.deepEqual(d.sezioni.map((s) => s.chiave), ["pasti", "spese", "task", "abitudini", "corpo"]);
  assert.match(d.testo, /2 pasti, circa 850 kcal/);
  assert.match(d.testo, /€ 19,5 in 2 spese/);
  assert.match(d.testo, /1 su 2 fatte/);
  const corpo = d.sezioni.find((s) => s.chiave === "corpo").righe.join(" | ");
  assert.match(corpo, /peso 76,4 kg/);
  assert.match(corpo, /Panca 3×8 a 60 kg/);
  assert.match(corpo, /Corsa 30 min/);
});

test("un giorno vuoto lo dice chiaramente, senza inventare", () => {
  const d = compilaDiario({ data: "2026-10-13", log: null });
  assert.equal(d.vuoto, true);
  assert.match(d.testo, /non ha registrato niente/);
  assert.deepEqual(d.sezioni, []);
});

test("una spesa senza importo non rompe la somma", () => {
  const d = compilaDiario({ data: "2026-10-14", spese: [{ description: "cena", amount: null }, { description: "taxi", amount: 12 }] });
  assert.match(d.testo, /€ 12 in 2 spese/);
});
