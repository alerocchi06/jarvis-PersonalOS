import { test } from "node:test";
import assert from "node:assert/strict";
import { raggruppaPerGiorno, unisciVoci, vocePerEsercizio } from "../lib/lyfta.js";

const workout = {
  id: 1001,
  workout_perform_date: "2026-11-11T17:05:00.000Z",
  exercises: [
    {
      exercise_id: 2,
      excercise_name: "Bench Press",
      sets: [
        { weight: "80", reps: "5", is_completed: true },
        { weight: "90", reps: "3", is_completed: true },
        { weight: "100", reps: "1", is_completed: false },
      ],
    },
    { exercise_id: 3, excercise_name: "Plank", sets: [{ weight: "", reps: "", duration: "60", is_completed: true }] },
  ],
};

test("un esercizio: serie fatte, peso più alto, ripetizioni di quella serie", () => {
  const r = vocePerEsercizio(workout.exercises[0], workout, 0);
  assert.equal(r.date, "2026-11-11");
  assert.equal(r.voce.exercise, "Bench Press");
  assert.equal(r.voce.sets, 3); // "is_completed" non conta: Lyfta lo lascia spento anche negli allenamenti finiti
  assert.equal(r.voce.weight, 100);
  assert.equal(r.voce.reps, 1);
  assert.equal(r.voce.lyftaId, "1001:2");
});

test("senza ripetizioni (plank a tempo) la voce non si crea; la data è quella italiana", () => {
  assert.equal(vocePerEsercizio(workout.exercises[1], workout, 1), null);
  const tardi = { ...workout, workout_perform_date: "2026-11-11T23:30:00.000Z" };
  assert.equal(raggruppaPerGiorno([tardi])["2026-11-12"].length, 1);
});

test("unisciVoci: la seconda sincronizzazione non fa doppioni e non tocca le voci a mano", () => {
  const nuove = raggruppaPerGiorno([workout])["2026-11-11"];
  const a_mano = { exercise: "Curl", sets: 3, reps: 10, weight: 12, at: "2026-11-11T10:00:00.000Z" };
  const prima = unisciVoci([a_mano], nuove);
  assert.equal(prima.cambiato, true);
  assert.equal(prima.workouts.length, 2);
  const seconda = unisciVoci(prima.workouts, nuove);
  assert.equal(seconda.cambiato, false);
  assert.equal(seconda.workouts.length, 2);
});

test("unisciVoci: se correggi un peso su Lyfta, la voce si aggiorna", () => {
  const nuove = raggruppaPerGiorno([workout])["2026-11-11"];
  const corretto = raggruppaPerGiorno([{ ...workout, exercises: [{ ...workout.exercises[0], sets: [{ weight: "95", reps: "3", is_completed: true }] }] }])["2026-11-11"];
  const r = unisciVoci(nuove, corretto);
  assert.equal(r.cambiato, true);
  assert.equal(r.workouts.length, 1);
  assert.equal(r.workouts[0].weight, 95);
});

test("in libbre (weight_unit lb) il peso diventa kg", () => {
  const lb = { ...workout, weight_unit: "lb", exercises: [{ exercise_id: 9, excercise_name: "Squat", sets: [{ weight: "225", reps: "5", is_completed: true }] }] };
  assert.equal(vocePerEsercizio(lb.exercises[0], lb, 0).voce.weight, 102.1);
});

test("prossimo allenamento: il primo non fatto da oggi in poi", async () => {
  const { prossimoAllenamento } = await import("../lib/lyfta.js");
  const prog = [
    { scheduled_date: "2026-11-10", title: "Vecchio", is_completed: false },
    { scheduled_date: "2026-11-18", title: "Day 2", is_completed: false },
    { scheduled_date: "2026-11-16", title: "Day 1: Chest and Triceps", is_completed: false },
    { scheduled_date: "2026-11-12", title: "Fatto", is_completed: true },
  ];
  assert.deepEqual(prossimoAllenamento(prog, "2026-11-11"), { data: "2026-11-16", titolo: "Day 1: Chest and Triceps" });
  assert.equal(prossimoAllenamento([], "2026-11-11"), null);
});

test("l'allenamento vero di oggi: serie con is_completed false e data senza fuso", () => {
  const legs = {
    id: 36658541, workout_perform_date: "2026-11-11 17:50:47", weight_unit: null,
    exercises: [
      { exercise_id: 236, excercise_name: "Sled 45° Leg Wide Press", exercise_type: "weight_reps", sets: [
        { weight: "120.000", reps: "10", is_completed: false }, { weight: "170.000", reps: "10", is_completed: false }, { weight: "200.000", reps: "8", is_completed: false } ] },
      { exercise_id: 999, excercise_name: "45 degrees Back Extension", exercise_type: "weight_reps", sets: [
        { weight: "0.000", reps: "10", is_completed: false }, { weight: "0.000", reps: "10", is_completed: false } ] },
    ],
  };
  const g = raggruppaPerGiorno([legs]);
  assert.deepEqual(Object.keys(g), ["2026-11-11"]);
  assert.equal(g["2026-11-11"].length, 2);
  assert.equal(g["2026-11-11"][0].sets, 3);
  assert.equal(g["2026-11-11"][0].weight, 200);
  assert.equal(g["2026-11-11"][0].reps, 8);
  assert.equal(g["2026-11-11"][1].weight, null); // a corpo libero: nessun peso
  // 23:30 UTC = già il giorno dopo in Italia
  const tardi = raggruppaPerGiorno([{ ...legs, workout_perform_date: "2026-11-11 23:30:00" }]);
  assert.deepEqual(Object.keys(tardi), ["2026-11-12"]);
});

test("ogni esercizio porta l'elenco di tutte le serie (per il popup), in kg", () => {
  const w = { id: 5, workout_perform_date: "2026-11-11 17:50:47", weight_unit: "lb", exercises: [{ exercise_id: 1, excercise_name: "Squat", sets: [{ weight: "135", reps: "10" }, { weight: "185", reps: "8" }, { weight: "0", reps: "12" }] }] };
  const v = raggruppaPerGiorno([w])["2026-11-11"][0];
  assert.deepEqual(v.serie, [{ reps: 10, weight: 61.2 }, { reps: 8, weight: 83.9 }, { reps: 12, weight: null }]);
  // ricontrollata con le stesse serie: nessun cambiamento
  assert.equal(unisciVoci([v], [v]).cambiato, false);
  // una serie in più: cambia
  assert.equal(unisciVoci([v], [{ ...v, serie: [...v.serie, { reps: 5, weight: 90 }] }]).cambiato, true);
});

test("gruppoDi: il primo gruppo muscolare di Lyfta in italiano", async () => {
  const { gruppoDi } = await import("../lib/lyfta.js");
  assert.equal(gruppoDi('["19","1"]'), "Quadricipiti");
  assert.equal(gruppoDi(["8"]), "Polpacci");
  assert.equal(gruppoDi('["3"]'), "Anche");
  assert.equal(gruppoDi("boh"), null);
  assert.equal(gruppoDi(null), null);
  // e arriva nella voce
  const v = raggruppaPerGiorno([{ id: 7, workout_perform_date: "2026-11-11 17:00:00", exercises: [{ exercise_id: 236, excercise_name: "Sled", gruppo: "Quadricipiti", sets: [{ weight: "100", reps: "10" }] }] }])["2026-11-11"][0];
  assert.equal(v.gruppo, "Quadricipiti");
});
