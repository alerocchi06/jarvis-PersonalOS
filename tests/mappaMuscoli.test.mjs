import { test } from "node:test";
import assert from "node:assert/strict";
import { partiDaGruppi, gradino, PARTI } from "../lib/mappaMuscoli.js";

test("i gruppi di Lyfta diventano parti del corpo, i gruppi larghi si spalmano", () => {
  const { parti, senzaParte, max } = partiDaGruppi([
    { gruppo: "Petto", serie: 14 }, { gruppo: "Schiena", serie: 12 }, { gruppo: "Braccia", serie: 6 }, { gruppo: "Bicipiti", serie: 2 },
    { gruppo: "Cosce", serie: 9 }, { gruppo: "Anche", serie: 4 }, { gruppo: "Cardio", serie: 3 }, { gruppo: "Corpo intero", serie: 1 },
  ]);
  assert.equal(parti.petto, 14);
  assert.deepEqual([parti.trapezi, parti.dorsali, parti.lombari], [12, 12, 12]);
  assert.equal(parti.bicipiti, 8, "Braccia + Bicipiti");
  assert.equal(parti.tricipiti, 6);
  assert.deepEqual([parti.quadricipiti, parti.femorali], [9, 9]);
  assert.equal(parti.glutei, 4);
  assert.equal(senzaParte, 4, "Cardio e Corpo intero non hanno una parte");
  assert.equal(max, 14);
  for (const p of Object.keys(parti)) assert.ok(PARTI.includes(p), p);
});

test("niente dati, dati sporchi, nomi già di Jarvis", () => {
  assert.deepEqual(partiDaGruppi([]), { parti: {}, senzaParte: 0, max: 0 });
  assert.deepEqual(partiDaGruppi(null).parti, {});
  assert.deepEqual(partiDaGruppi([{ gruppo: "petto", serie: 0 }, { gruppo: null, serie: 3 }, { gruppo: "Dorsali", serie: "5" }]), { parti: { dorsali: 5 }, senzaParte: 3, max: 5 });
});

test("i quattro gradini di colore", () => {
  assert.equal(gradino(0, 10), 0);
  assert.equal(gradino(2, 10), 1);
  assert.equal(gradino(4, 10), 2);
  assert.equal(gradino(7, 10), 3);
  assert.equal(gradino(10, 10), 4);
  assert.equal(gradino(3, 0), 0);
});
