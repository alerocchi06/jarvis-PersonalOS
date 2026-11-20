import { test } from "node:test";
import assert from "node:assert/strict";
import { UNDOABLE_DESTINATIONS, MOVABLE_DESTINATIONS } from "../lib/captureDestinations.js";

// Le destinazioni della cattura sono nove e fisse (lib/classify.js,
// DESTINATIONS). I due sottoinsiemi non devono mai contenerne una che non
// esiste, né permettere di toccare un saldo o una cronologia.
const ALL = ["task", "persone", "finanze", "nutrizione", "salute", "obiettivi", "memoria", "debiti", "calendario"];

test("annullabili e spostabili sono sottoinsiemi delle nove destinazioni", () => {
  for (const d of [...UNDOABLE_DESTINATIONS, ...MOVABLE_DESTINATIONS]) assert.ok(ALL.includes(d), d);
});

test("debiti, memoria e salute non si annullano né si spostano", () => {
  for (const d of ["debiti", "memoria", "salute"]) {
    assert.equal(UNDOABLE_DESTINATIONS.includes(d), false, `annullabile: ${d}`);
    assert.equal(MOVABLE_DESTINATIONS.includes(d), false, `spostabile: ${d}`);
  }
});

test("il calendario si annulla ma non si sposta", () => {
  assert.ok(UNDOABLE_DESTINATIONS.includes("calendario"));
  assert.equal(MOVABLE_DESTINATIONS.includes("calendario"), false);
});

test("non ci sono doppioni nelle liste", () => {
  assert.equal(new Set(UNDOABLE_DESTINATIONS).size, UNDOABLE_DESTINATIONS.length);
  assert.equal(new Set(MOVABLE_DESTINATIONS).size, MOVABLE_DESTINATIONS.length);
});
