import { test } from "node:test";
import assert from "node:assert/strict";
import { fasciaDiOra, pastiFrequenti } from "../lib/pastiFrequenti.js";

// l'ora di un istante "AAAA-MM-GGTHH:MM" scritto direttamente (nei test non c'è fuso)
const oraDi = (t) => Number(String(t).slice(11, 13));
const pasto = (data, hh, name, calories) => ({ name, calories, protein: 10, carbs: 50, fat: 5, time: `${data}T${hh}:00` });

const rows = [
  { date: "2026-11-09", meals: [pasto("2026-11-09", "08", "Cappuccino e cornetto", 380), pasto("2026-11-09", "13", "Pasta al pomodoro", 620)] },
  { date: "2026-11-08", meals: [pasto("2026-11-08", "08", "Cappuccino e cornetto", 400), pasto("2026-11-08", "13", "Pasta al pomodoro", 640), pasto("2026-11-08", "20", "Pizza", 900)] },
  { date: "2026-11-07", meals: [pasto("2026-11-07", "09", "Cappuccino e cornetto", 390), pasto("2026-11-07", "13", "Riso e pollo", 700)] },
  { date: "2026-11-10", meals: [pasto("2026-11-10", "08", "Cappuccino e cornetto", 380)] },   // oggi: non conta
];

test("le fasce orarie", () => {
  assert.deepEqual([4, 5, 10, 11, 14, 15, 18, 19, 23].map(fasciaDiOra), ["cena", "colazione", "colazione", "pranzo", "pranzo", "spuntino", "spuntino", "cena", "cena"]);
});

test("i pasti ripetuti della fascia, i più frequenti prima, con le calorie dell'ultima volta", () => {
  const c = pastiFrequenti(rows, "colazione", { oggi: "2026-11-10", oraDi });
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].name, c[0].volte, c[0].calories], ["Cappuccino e cornetto", 3, 380]);
  const p = pastiFrequenti(rows, "pranzo", { oggi: "2026-11-10", oraDi });
  assert.deepEqual(p.map((x) => [x.name, x.volte]), [["Pasta al pomodoro", 2]], "il riso e pollo c'è una volta sola: non conta");
});

test("oggi non conta e quello già mangiato non si ripropone", () => {
  assert.equal(pastiFrequenti(rows, "colazione", { oggi: "2026-11-09", oraDi })[0].volte, 3, "con oggi=9 novembre il 9 è escluso e il 10 conta");
  assert.deepEqual(pastiFrequenti(rows, "colazione", { oggi: "2026-11-10", oraDi, gia: ["cappuccino e CORNETTO "] }), []);
});

test("dati strani non rompono nulla", () => {
  assert.deepEqual(pastiFrequenti(null, "pranzo", { oggi: "x", oraDi }), []);
  assert.deepEqual(pastiFrequenti([{ date: "a", meals: [{ name: "", calories: 5, time: "2026-11-01T13:00" }, { name: "x", calories: null, time: "2026-11-01T13:00" }] }], "pranzo", { oggi: "x", oraDi }), []);
});

test("un pasto senza tutte le macro non si propone (il tocco non deve far stimare di nuovo)", () => {
  const senza = (d) => ({ date: d, meals: [{ name: "Toast", calories: 300, protein: null, carbs: 30, fat: 10, time: `${d}T08:00` }] });
  assert.deepEqual(pastiFrequenti([senza("2026-11-08"), senza("2026-11-09")], "colazione", { oggi: "2026-11-10", oraDi }), []);
});

test("il pasto frequente propone le calorie dell'ultima volta per DATA, non per ora (brainstorming 5 dic)", () => {
  const meal = (time, calories) => ({ name: "Pasta al pomodoro", calories, protein: 12, carbs: 80, fat: 8, time });
  const rows = [{ date: "2026-11-30", meals: [meal("13:30", 900)] }, { date: "2026-12-04", meals: [meal("12:45", 600)] }];
  const [p] = pastiFrequenti(rows, "pranzo", { oggi: "2026-12-05", oraDi: (t) => Number(t.slice(0, 2)) });
  assert.equal(p.calories, 600);
});
