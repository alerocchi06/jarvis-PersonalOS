import { test } from "node:test";
import assert from "node:assert/strict";
import { azioneTasto } from "../lib/scorciatoie.js";
import { stagioneFinita } from "../lib/f1Stagione.js";

const sezioni = ["home", "corpo", "finanze", "crm"];

test("un tasto solo: numeri per le sezioni, lettere per le azioni", () => {
  assert.deepEqual(azioneTasto({ key: "2" }, { sezioni }), { tipo: "sezione", id: "corpo" });
  assert.deepEqual(azioneTasto({ key: "," }, { sezioni }), { tipo: "sezione", id: "settings" });
  assert.deepEqual(azioneTasto({ key: "k" }, { sezioni }), { tipo: "comandi" });
  assert.deepEqual(azioneTasto({ key: "/" }, { sezioni }), { tipo: "comandi" });
  assert.deepEqual(azioneTasto({ key: "N" }, { sezioni }), { tipo: "scrivi" });
  assert.deepEqual(azioneTasto({ key: "j" }, { sezioni }), { tipo: "jarvis" });
  assert.equal(azioneTasto({ key: "9" }, { sezioni }), null);
  assert.equal(azioneTasto({ key: "a" }, { sezioni }), null);
});

test("mentre si scrive i tasti sono lettere; con ⌘ valgono solo K e J", () => {
  assert.equal(azioneTasto({ key: "n" }, { scrivendo: true, sezioni }), null);
  assert.equal(azioneTasto({ key: "1" }, { scrivendo: true, sezioni }), null);
  assert.deepEqual(azioneTasto({ key: "k", metaKey: true }, { scrivendo: true, sezioni }), { tipo: "comandi" });
  assert.deepEqual(azioneTasto({ key: "j", ctrlKey: true }, { sezioni }), { tipo: "jarvis" });
  assert.equal(azioneTasto({ key: "1", metaKey: true }, { sezioni }), null);
  assert.equal(azioneTasto({ key: "r", metaKey: true }, { sezioni }), null);
});

test("F1: finita solo senza gare, con un'ultima gara, in inverno", () => {
  assert.equal(stagioneFinita({ next: null, last: { name: "x" } }, "2026-12-06"), true);
  assert.equal(stagioneFinita({ next: null, last: { name: "x" } }, "2027-01-20"), true);
  assert.equal(stagioneFinita({ next: { name: "y" }, last: { name: "x" } }, "2026-12-06"), false);
  assert.equal(stagioneFinita({ next: null, last: null }, "2026-12-06"), false);
  assert.equal(stagioneFinita({ next: null, last: { name: "x" } }, "2026-07-10"), false);
});
