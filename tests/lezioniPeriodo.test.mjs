// "Lezioni di oggi" solo dentro il periodo dei corsi (dal … al …), come già fa "La tua giornata".
import { test } from "node:test";
import assert from "node:assert/strict";
import { orarioInCorso } from "../lib/uniFrase.js";

const uni = { schedule: [{ id: "1", subject: "Analisi", day: 1, start: "08:30", end: "10:00" }], scheduleFrom: "2026-09-28", scheduleTo: "2026-12-04" };

test("finiti i corsi l'orario non vale più", () => assert.deepEqual(orarioInCorso(uni, "2026-12-08"), []));
test("prima dell'inizio nemmeno", () => assert.deepEqual(orarioInCorso(uni, "2026-09-22"), []));
test("dentro il periodo (estremi compresi) sì", () => {
  assert.equal(orarioInCorso(uni, "2026-12-04").length, 1);
  assert.equal(orarioInCorso(uni, "2026-09-28").length, 1);
});
test("senza date l'orario vale sempre, come prima", () => assert.equal(orarioInCorso({ schedule: uni.schedule }, "2027-06-01").length, 1));
test("senza orario: elenco vuoto", () => assert.deepEqual(orarioInCorso(null, "2026-12-08"), []));
