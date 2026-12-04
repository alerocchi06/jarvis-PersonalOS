import { test } from "node:test";
import assert from "node:assert/strict";
import { partiCambiate, suCopiaFresca } from "../lib/universitaSalva.js";

test("aggiungere un esame dal computer non cancella le spunte date intanto dal telefono", () => {
  const piano = { fatti: { altro: [] } };
  const aperta = { exams: [{ id: 1 }], schedule: [], studyPlan: piano };             // la copia del computer, letta stamattina
  const fresca = { ...aperta, studyPlan: { fatti: { altro: ["manuale|Fisica|2026-11-25|File 9"] } } };   // il telefono ha spuntato
  const dopo = { ...aperta, exams: [...aperta.exams, { id: 2 }] };                   // il computer aggiunge un esame
  assert.deepEqual(partiCambiate(aperta, dopo), ["exams"]);
  const scritto = suCopiaFresca(aperta, dopo, fresca);
  assert.deepEqual(scritto.exams, [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(scritto.studyPlan.fatti.altro, ["manuale|Fisica|2026-11-25|File 9"]);   // la spunta del telefono resta
});

test("una parte tolta si toglie; le parti scritte da altri (arredo della casa, missioni) restano; senza copia fresca si scrive com'era", () => {
  const aperta = { exams: [], vecchio: 1 };
  const dopo = { exams: [] };
  const fresca = { exams: [], vecchio: 1, casaArredo: ["lampada"], missioni: [{ id: "m" }] };
  assert.deepEqual(suCopiaFresca(aperta, dopo, fresca), { exams: [], casaArredo: ["lampada"], missioni: [{ id: "m" }] });
  assert.equal(suCopiaFresca(aperta, dopo, null), dopo);
});
