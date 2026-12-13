import { test } from "node:test";
import assert from "node:assert/strict";
import { punteggioVoce, livelloXp, volumeVoce, analisiPunteggio, fraseConfronto } from "../lib/punteggioAllenamento.js";

test("una voce vale serie × ripetizioni × (1 + carico / peso)", () => {
  assert.equal(punteggioVoce({ sets: 3, reps: 10, weight: 80 }, 80), 60);          // 30 × (1 + 1)
  assert.equal(punteggioVoce({ sets: 3, reps: 10, weight: null }, 80), 30);        // corpo libero
  assert.equal(punteggioVoce({ sets: 3, reps: 10, weight: 70 }, null), 60);        // senza peso corporeo: 70 kg
  assert.equal(punteggioVoce({ sets: 0, reps: 10 }, 80), 0);
  assert.equal(volumeVoce({ sets: 3, reps: 10, weight: 20 }), 600);
  assert.equal(volumeVoce({ sets: 3, reps: 10, weight: null }), 0);
});

const g = (date, ...w) => ({ date, weight: 80, workouts: w.map(([sets, reps, weight]) => ({ exercise: "x", sets, reps, weight })) });

test("punteggio di oggi, della settimana e confronto con le settimane prima", () => {
  // oggi giovedì 5 nov 2026 (settimana dal 2 nov). Questa settimana: lun 80 punti, gio 40 → 120.
  // Settimane prima: 26 ott = 100, 19 ott = 50, 12 ott = 0, 5 ott = 0 → media delle attive = 75.
  const rows = [
    g("2026-11-02", [4, 10, 80]),             // 40 × 2 = 80
    g("2026-11-05", [4, 10, null]),           // 40
    g("2026-10-27", [5, 10, 80]),             // 50 × 2 = 100
    g("2026-10-20", [5, 10, null]),           // 50
  ];
  const a = analisiPunteggio(rows, "2026-11-05");
  assert.equal(a.oggi.punti, 40);
  assert.equal(a.oggi.volume, 0);
  assert.equal(a.settimana, 120);
  assert.equal(a.media, 75);
  assert.equal(a.variazione, 60);
  assert.deepEqual(a.record, { inizio: "2026-11-02", punti: 120, questa: true });
  assert.equal(fraseConfronto(a), "60% sopra la tua media delle ultime settimane.");
});

test("senza storico e senza allenamenti", () => {
  const vuoto = analisiPunteggio([], "2026-11-05");
  assert.equal(vuoto.settimana, 0);
  assert.equal(vuoto.oggi, null);
  assert.equal(vuoto.record, null);
  assert.equal(fraseConfronto(vuoto), "Questa settimana non hai ancora punteggio.");
  const prima = analisiPunteggio([g("2026-11-03", [3, 10, 40])], "2026-11-05");
  assert.equal(prima.variazione, null);
  assert.match(fraseConfronto(prima), /prima settimana/);
});

test("i livelli di esperienza: 60 XP al livello 2, 180 al 3, 360 al 4", () => {
  assert.equal(livelloXp(0).livello, 1);
  assert.equal(livelloXp(59).livello, 1);
  assert.equal(livelloXp(60).livello, 2);
  assert.equal(livelloXp(179).livello, 2);
  assert.equal(livelloXp(180).livello, 3);
  assert.equal(livelloXp(360).livello, 4);
  const l = livelloXp(120);
  assert.deepEqual([l.livello, l.daXp, l.aXp, l.perc], [2, 60, 180, 50]);
  // Casi strani: Infinity, NaN, negativo non devono mai bloccare il ciclo
  assert.equal(livelloXp(Infinity).livello, 1);
  assert.equal(livelloXp(NaN).livello, 1);
  assert.equal(livelloXp(-50).livello, 1);
});
