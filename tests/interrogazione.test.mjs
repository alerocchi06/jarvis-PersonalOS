import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInterrogaMessages, parseTurno, votoFinale, etichettaVoto, DOMANDE } from "../lib/interrogazione.js";

test("i messaggi per il modello: regole, materia, argomenti e la storia a turni", () => {
  const m = buildInterrogaMessages({ materia: "Analisi 1", argomenti: ["limiti", "derivate"], storia: [{ domanda: "Cos'è un limite?", risposta: "Il valore a cui tende f." }] });
  assert.equal(m[0].role, "system");
  assert.match(m[0].content, new RegExp(`la numero ${DOMANDE}`));
  assert.match(m[1].content, /Analisi 1[\s\S]*limiti; derivate/);
  assert.equal(m[2].role, "assistant");
  assert.match(m[3].content, /domanda 1 di 5[\s\S]*Il valore a cui tende f/);
});

test("il turno si legge: durante, alla fine, e con voti fuori scala o testo rotto", () => {
  const t = parseTurno('Ecco: {"voto": 7.26, "feedback": "Quasi giusto.", "domanda": "E la derivata?"}');
  assert.deepEqual(t, { voto: 7.3, feedback: "Quasi giusto.", domanda: "E la derivata?", finale: null });
  const f = parseTurno('{"voto": 12, "feedback": "ok", "domanda": "ignorata", "finale": {"punti_forti": ["limiti"], "da_ripassare": ["integrali", ""], "giudizio": "Buona base."}}');
  assert.equal(f.voto, 10);
  assert.equal(f.domanda, null);
  assert.deepEqual(f.finale.da_ripassare, ["integrali"]);
  assert.equal(parseTurno("boh"), null);
  assert.equal(parseTurno('{"feedback":"niente domanda"}'), null);
  assert.equal(parseTurno('{"voto":"x","domanda":"Prima domanda?"}').voto, null);
});

test("il voto d'esame è la media × 3, e le etichette", () => {
  assert.equal(votoFinale([8, 9, 7, 8, 8]), 24);
  assert.equal(votoFinale([10, 10, 10]), 30);
  assert.equal(votoFinale([]), null);
  assert.equal(etichettaVoto(30), "30 e lode");
  assert.equal(etichettaVoto(28), "28/30 — ottimo");
  assert.equal(etichettaVoto(15), "15/30 — da ripassare");
  assert.equal(etichettaVoto(null), "—");
});
