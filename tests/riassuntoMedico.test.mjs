import { test } from "node:test";
import assert from "node:assert/strict";
import { riassuntoMedico } from "../lib/riassuntoMedico.js";

test("il riassunto mette insieme sonno, peso, passi, allenamenti e pasti degli ultimi giorni", () => {
  const righe = [
    { date: "2026-11-01", sleepHours: 3, weight: 90 },   // fuori dai 14 giorni: non conta
    { date: "2026-11-25", sleepHours: 7, weight: 82.4, steps: 8000, workouts: [{ name: "Palestra" }], mealsCount: 3, calories: 2100, protein: 120 },
    { date: "2026-12-01", sleepHours: 5.5, steps: 6000, workouts: [{ name: "Palestra" }, { name: "Corsa" }], mealsCount: 2, calories: 1900, protein: 100 },
    { date: "2026-12-05", sleepHours: 8, weight: 81.9 },
  ];
  const t = riassuntoMedico(righe, { oggi: "2026-12-05", giorni: 14 });
  assert.match(t, /dal 22 novembre al 5 dicembre/);
  assert.match(t, /Sonno: in media 6,8 ore a notte \(da 5,5 a 8\), 3 notti registrate, 1 sotto le 6 ore/);
  assert.match(t, /Peso: da 82,4 kg \(25 novembre\) a 81,9 kg \(5 dicembre\), -0,5 kg/);
  assert.match(t, /Passi: in media 7\.?000 al giorno/);
  assert.match(t, /Allenamenti: 3 \(Palestra ×2, Corsa\)/);
  assert.match(t, /2 giorni con i pasti registrati, in media 2000 kcal e 110 g di proteine/);
  assert.match(t, /medicine non sono incluse/);
});

test("senza dati lo dice, non inventa", () => {
  const t = riassuntoMedico([], { oggi: "2026-12-05" });
  assert.match(t, /Sonno: nessun dato registrato/);
  assert.match(t, /Peso: nessun dato registrato/);
  assert.match(t, /Allenamenti: nessuno registrato/);
});

test("un solo dato: singolare e niente intervalli; pasti senza calorie senza numeri falsi", () => {
  const t = riassuntoMedico([{ date: "2026-12-05", sleepHours: 7, steps: 5000, mealsCount: 2, calories: 0 }], { oggi: "2026-12-05" });
  assert.match(t, /Sonno: 7 ore \(una sola notte registrata\)/);
  assert.match(t, /\(un giorno con il dato\)/);
  assert.match(t, /Alimentazione: un giorno con i pasti registrati, senza calorie stimate/);
});

test("gli esercizi di una seduta sono UN allenamento; contano anche quelli del Watch, senza doppioni", () => {
  const righe = [
    { date: "2026-12-01", workouts: [{ exercise: "Panca" }, { exercise: "Squat" }, { exercise: "Stacco" }], watchWorkouts: [{ tipo: "Pesi", minuti: 60 }, { tipo: "Corsa", minuti: 20 }] },
    { date: "2026-12-03", workouts: [{ exercise: "Panca" }] },
    { date: "2026-12-04", watchWorkouts: [{ tipo: "Pesi", minuti: 45 }] },
  ];
  const t = riassuntoMedico(righe, { oggi: "2026-12-05" });
  assert.match(t, /Allenamenti: 4 \(Palestra ×2, Corsa, Pesi\)/);
});
