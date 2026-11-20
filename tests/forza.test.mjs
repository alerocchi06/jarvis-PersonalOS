import { test } from "node:test";
import assert from "node:assert/strict";
import { stima1RM, riconosci, livello, analisiForza } from "../lib/forza.js";

test("il massimo stimato (Epley) e i suoi limiti", () => {
  assert.equal(stima1RM(100, 1), 103.3);
  assert.equal(stima1RM(80, 5), 93.3);
  assert.equal(stima1RM(50, 30), stima1RM(50, 12));          // oltre 12 ripetizioni non si fida
  assert.equal(stima1RM(0, 5), null);
  assert.equal(stima1RM("boh", 5), null);
});

test("riconosce l'esercizio dal nome", () => {
  assert.equal(riconosci("Panca piana").alzata, "panca");
  assert.equal(riconosci("squat al multipower").alzata, "squat");
  assert.equal(riconosci("Stacco rumeno").alzata, "stacco");
  assert.deepEqual(riconosci("Curl manubri").muscoli, ["bicipiti"]);
  assert.deepEqual(riconosci("Leg press").muscoli, ["quadricipiti", "glutei"]);
  assert.equal(riconosci("Leg press").alzata, null);          // la pressa non è lo squat
  assert.deepEqual(riconosci("zumba"), { alzata: null, muscoli: [] });
});

test("il livello di un'alzata e quanto manca al prossimo", () => {
  // panca, 80 kg di peso corporeo: soglie 0.5/0.75/1.25/1.75/2.0 → 40, 60, 100, 140, 160 kg
  const sotto = livello("panca", 30, 80);
  assert.equal(sotto.nome, "Si parte");
  assert.deepEqual(sotto.prossimo, { nome: "Bronzo", kg: 40 });
  const l = livello("panca", 70, 80);
  assert.equal(l.nome, "Argento");
  assert.deepEqual(l.prossimo, { nome: "Oro", kg: 100 });
  assert.equal(livello("panca", 200, 80).nome, "Titano");
  assert.equal(livello("panca", 200, 80).prossimo, null);
  assert.equal(livello("panca", 70, null), null);              // senza peso corporeo non si può dire
  assert.equal(livello("corsa", 70, 80), null);
});

test("analisi: record, livelli, muscoli della settimana", () => {
  const rows = [
    { date: "2026-11-01", weight: 80, workouts: [{ exercise: "Panca", sets: 3, reps: 5, weight: 60 }] },
    { date: "2026-11-04", weight: 80.5, workouts: [{ exercise: "panca", sets: 3, reps: 5, weight: 70 }, { exercise: "Curl", sets: 3, reps: 10, weight: 12 }] },
    { date: "2026-10-01", weight: 81, workouts: [{ exercise: "Squat", sets: 5, reps: 5, weight: 90 }] },
  ];
  const a = analisiForza(rows, "2026-11-06");
  assert.equal(a.pesoCorporeo, 80.5);                          // l'ultimo peso registrato
  const panca = a.record.find((r) => r.nome.toLowerCase() === "panca");
  assert.equal(panca.max, stima1RM(70, 5));
  assert.equal(panca.nuovo, true);                             // la volta più recente batte le precedenti, nell'ultima settimana
  assert.equal(a.record.find((r) => r.nome === "Squat").nuovo, false);   // una volta sola: non è un "nuovo" record
  assert.deepEqual(a.alzate.map((x) => x.chiave).sort(), ["panca", "squat"]);
  // muscoli: solo ultimi 7 giorni (lo squat di ottobre non conta)
  const m = Object.fromEntries(a.settimana.map((x) => [x.nome, x.serie]));
  assert.equal(m.petto, 6);
  assert.equal(m.bicipiti, 3);
  assert.equal(m.quadricipiti, undefined);
  assert.ok(a.livelloGenerale);
});
