import { test } from "node:test";
import assert from "node:assert/strict";
import { pattoDi, conPatto, scadenzaPatto, pattiPersi } from "../lib/patti.js";

test("il patto si scrive e si legge come etichetta nascosta, uno solo per task", () => {
  const tags = conPatto(["fisica", "giorno:2026-12-11"], { importo: "15", persona: "Marco" });
  assert.deepEqual(tags, ["fisica", "giorno:2026-12-11", "patto:15:Marco"]);
  assert.deepEqual(pattoDi({ tags }), { importo: 15, persona: "Marco" });
  const nuovo = conPatto(tags, { importo: 7.5, persona: "Giulia Bianchi" });
  assert.equal(nuovo.filter((t) => t.startsWith("patto:")).length, 1, "il vecchio si toglie");
  assert.deepEqual(pattoDi({ tags: nuovo }), { importo: 7.5, persona: "Giulia Bianchi" });
  assert.deepEqual(conPatto(nuovo, null), ["fisica", "giorno:2026-12-11"], "togliere il patto");
  assert.deepEqual(conPatto([], { importo: 0, persona: "Marco" }), [], "importo non valido");
  assert.equal(pattoDi({ tags: ["patto:abc:Marco"] }), null);
});

test("si perde a mezzogiorno del giorno dopo (12 ore di grazia), solo se non fatto e con un giorno", () => {
  const task = { id: "t", title: "Relazione", tags: ["giorno:2026-12-11", "patto:15:Marco"], completedAt: null };
  assert.equal(scadenzaPatto(task), "2026-12-12T11:00:00.000Z", "le 12 di Roma in inverno");
  assert.equal(pattiPersi([task], Date.parse("2026-12-12T08:00:00Z")).length, 0, "la mattina dopo: ancora in grazia");
  assert.equal(pattiPersi([task], Date.parse("2026-12-12T11:00:00Z")).length, 1);
  assert.equal(pattiPersi([{ ...task, completedAt: "2026-12-12T07:00:00Z" }], Date.parse("2026-12-13T00:00:00Z")).length, 0, "fatto (anche in ritardo, nella grazia): salvo");
  assert.equal(pattiPersi([{ ...task, tags: ["patto:15:Marco"] }], Date.parse("2027-01-01T00:00:00Z")).length, 0, "senza giorno il patto non scatta");
});

test("l'etichetta del patto non si vede tra le etichette del task", async () => {
  const { etichetteVisibili } = await import("../lib/rimanda.js");
  assert.deepEqual(etichetteVisibili(["fisica", "giorno:2026-12-11", "patto:15:Marco"]), ["fisica"]);
});

test("revisione: un task finito DOPO la scadenza con la grazia fa risultare perso il patto", () => {
  const task = { id: "t", title: "Relazione", tags: ["giorno:2026-12-11", "patto:15:Marco"], completedAt: "2026-12-12T20:00:00Z" };
  assert.equal(pattiPersi([task], Date.parse("2026-12-13T09:00:00Z")).length, 1);
  assert.equal(pattiPersi([{ ...task, completedAt: "2026-12-12T09:00:00Z" }], Date.parse("2026-12-13T09:00:00Z")).length, 0, "nella grazia: salvo");
});
