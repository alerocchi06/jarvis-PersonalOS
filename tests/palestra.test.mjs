import { test } from "node:test";
import assert from "node:assert/strict";
import { riassuntoPalestra, confrontoPeso, giorniFa, descrizioneSerie, fraseSettimana } from "../lib/palestra.js";

const rows = [
  { date: "2026-11-06", workouts: [{ exercise: "Panca", sets: 3, reps: 8, weight: 62.5, at: "2026-11-06T10:00:00Z" }] },
  { date: "2026-11-03", workouts: [{ exercise: "panca", sets: 3, reps: 8, weight: 60, at: "2026-11-03T10:00:00Z" }, { exercise: "Squat", sets: 4, reps: 5, weight: 80, at: "2026-11-03T10:10:00Z" }] },
  { date: "2026-10-20", workouts: [{ exercise: "Squat", sets: 4, reps: 5, weight: null, at: "x" }] },
  { date: "2026-11-05", workouts: [] },
];

test("esercizi: unisce maiuscole, più recente prima, ultima e precedente", () => {
  const r = riassuntoPalestra(rows, "2026-11-06");
  assert.deepEqual(r.esercizi.map((e) => e.nome), ["Panca", "Squat"]);
  assert.equal(r.esercizi[0].ultima.weight, 62.5);
  assert.equal(r.esercizi[0].precedente.weight, 60);
  assert.equal(r.esercizi[1].volte, 2);
  assert.equal(r.oggi.length, 1);
  assert.equal(r.settimana, 2);
});

test("confronto del peso, con e senza storia", () => {
  const [panca, squat] = riassuntoPalestra(rows, "2026-11-06").esercizi;
  assert.equal(confrontoPeso(panca), "+2,5 kg rispetto alla volta prima");
  assert.equal(confrontoPeso(squat), null);
  assert.equal(confrontoPeso(null), null);
});

test("testi", () => {
  assert.equal(giorniFa("2026-11-06", "2026-11-06"), "oggi");
  assert.equal(giorniFa("2026-11-05", "2026-11-06"), "ieri");
  assert.equal(giorniFa("2026-11-03", "2026-11-06"), "3 giorni fa");
  assert.equal(descrizioneSerie({ sets: 3, reps: 8, weight: 62.5 }), "3×8 a 62,5 kg");
  assert.equal(descrizioneSerie({ sets: 3, reps: 12, weight: null }), "3×12");
  assert.equal(fraseSettimana(0), "Questa settimana non ti sei ancora allenato.");
  assert.equal(fraseSettimana(2), "Questa settimana ti sei allenato 2 giorni.");
});
