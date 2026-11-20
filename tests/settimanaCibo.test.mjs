import { test } from "node:test";
import assert from "node:assert/strict";
import { settimanaCibo, fraseSettimana } from "../lib/settimanaCibo.js";

const righe = [
  { date: "2026-11-03", calories: 2000, mealsCount: 3 },
  { date: "2026-11-04", calories: 2450, mealsCount: 4 },
  { date: "2026-11-06", calories: 1800, mealsCount: 3 },
  { date: "2026-11-09", calories: 2300, mealsCount: 3 },
  { date: "2026-11-10", calories: 500, mealsCount: 1 },   // oggi: a metà, non conta
  { date: "2026-11-05", calories: 0, mealsCount: 0 },     // solo il peso: nessun pasto
];

test("gli ultimi 7 giorni completi, oggi escluso, con i buchi a null", () => {
  const s = settimanaCibo(righe, "2026-11-10", 2300);
  assert.deepEqual(s.giorni.map((g) => g.date), ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09"]);
  assert.deepEqual(s.giorni.map((g) => g.kcal), [2000, 2450, null, 1800, null, null, 2300]);
  assert.equal(s.conDati, 4);
});

test("media e giorni dentro l'obiettivo (fino al 5% sopra)", () => {
  const s = settimanaCibo(righe, "2026-11-10", 2300);
  assert.equal(s.media, 2138);
  assert.equal(s.dentro, 3, "2000, 1800 e 2300 sì; 2450 è sopra il 5% (2415)");
  assert.equal(fraseSettimana(s), "Media 2138 kcal al giorno · 3 giorni su 4 dentro l'obiettivo.");
});

test("senza obiettivo c'è solo la media; con pochi dati niente frase", () => {
  assert.equal(fraseSettimana(settimanaCibo(righe, "2026-11-10", 0)), "Media 2138 kcal al giorno.");
  assert.equal(fraseSettimana(settimanaCibo([righe[0]], "2026-11-10", 2300)), null);
  assert.equal(fraseSettimana(settimanaCibo([], "2026-11-10", 2300)), null);
  assert.equal(settimanaCibo(null, "2026-11-10", 2300).media, null);
});

test("il passaggio di mese e anno funziona", () => {
  const s = settimanaCibo([], "2027-01-03", 2000);
  assert.deepEqual([s.giorni[0].date, s.giorni[6].date], ["2026-12-27", "2027-01-02"]);
});
