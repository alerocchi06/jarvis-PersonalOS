// La Scorciatoia di Salute non deve mai sostituire il registro della palestra (a mano e da Lyfta) con quello che manda lei.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unisciPalestra } from "../lib/watchImport.js";

const panca = { exercise: "Panca", sets: 3, reps: 8, weight: 60, at: "2026-12-08T10:00:00.000Z" };

test("un campo vuoto o un testo non toccano niente", () => {
  for (const v of ["", [], null, "palestra", {}, ["corsa"]]) assert.equal(unisciPalestra([panca], v), null);
});

test("le voci nuove si aggiungono, quelle già presenti non si ripetono", () => {
  const squat = { exercise: "Squat", sets: 4, reps: 6 };
  assert.deepEqual(unisciPalestra([panca], [panca, squat]), [panca, squat]);
  assert.equal(unisciPalestra([panca], [panca]), null);
});
