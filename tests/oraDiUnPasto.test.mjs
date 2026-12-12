// Un pasto con un orario non leggibile (per esempio "08:00" invece della data completa) faceva cadere tutta la schermata Cibo.
import test from "node:test";
import assert from "node:assert/strict";
import { getHourOf } from "../lib/date.js";

test("un orario non leggibile non manda in errore: torna NaN", () => {
  assert.ok(Number.isNaN(getHourOf(new Date("08:00"))));
  assert.ok(Number.isNaN(getHourOf("08:00")));
});

test("una data vera continua a dare l'ora di Roma", () => {
  assert.equal(getHourOf(new Date("2026-12-08T07:30:00Z")), 8);
});
