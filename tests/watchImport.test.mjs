import { test } from "node:test";
import assert from "node:assert/strict";
import { numeroNeiLimiti, sanificaWatchWorkouts, LIMITI } from "../lib/watchImport.js";

test("numeri dalla Scorciatoia: testo, virgola, vuoti e valori impossibili", () => {
  assert.deepEqual(numeroNeiLimiti("restingHeartRate", "58"), { valore: 58, motivo: null });
  assert.equal(numeroNeiLimiti("hrv", "42,5").valore, 42.5);
  assert.equal(numeroNeiLimiti("restingHeartRate", "").valore, null);
  assert.match(numeroNeiLimiti("restingHeartRate", 0).motivo, /fuori dai limiti/);        // la Scorciatoia manda 0 quando manca il dato
  assert.match(numeroNeiLimiti("restingHeartRate", 400).motivo, /fuori dai limiti/);
  assert.match(numeroNeiLimiti("hrv", "abc").motivo, /non è un numero/);
  assert.equal(LIMITI.hrv.max, 400);
});

test("allenamenti del Watch: nomi in italiano, numeri come testo, durata e kcal", () => {
  const { lista, scartati } = sanificaWatchWorkouts([
    { type: "Running", minutes: "32", kcal: "310", start: "2026-11-07T07:30:00Z" },
    { type: "Traditional Strength Training", duration: 45 },
    { type: "Curling", minutes: 20 },
  ]);
  assert.equal(scartati, 0);
  assert.deepEqual(lista[0], { tipo: "Corsa", minuti: 32, kcal: 310, inizio: "2026-11-07T07:30:00.000Z" });
  assert.deepEqual(lista[1], { tipo: "Pesi", minuti: 45 });
  assert.equal(lista[2].tipo, "Curling");
});

test("voci non valide si scartano e se ne contano al massimo 12", () => {
  const r = sanificaWatchWorkouts([{ type: "Run", minutes: 0 }, { minutes: 30 }, null, { type: "Run", minutes: 700 }, { type: "Yoga", minutes: 30, kcal: 99999 }]);
  assert.equal(r.lista.length, 1);
  assert.equal(r.lista[0].kcal, undefined);
  assert.equal(r.scartati, 4);
  const molti = sanificaWatchWorkouts(Array.from({ length: 15 }, () => ({ type: "Walk", minutes: 10 })));
  assert.equal(molti.lista.length, 12);
  assert.equal(molti.scartati, 3);
});

test("non è una lista: niente da salvare", () => {
  assert.equal(sanificaWatchWorkouts(undefined).lista, null);
  assert.equal(sanificaWatchWorkouts("corsa").lista, null);
  assert.deepEqual(sanificaWatchWorkouts([]).lista, []);
});
