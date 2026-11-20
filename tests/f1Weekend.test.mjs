import { test } from "node:test";
import assert from "node:assert/strict";
import { costruisciSessioni, statoSessioni, perGiorno } from "../lib/f1Weekend.js";

const gara = {
  date: "2026-11-08", time: "17:00:00Z",
  FirstPractice: { date: "2026-11-06", time: "14:30:00Z" },
  SecondPractice: { date: "2026-11-06", time: "18:00:00Z" },
  ThirdPractice: { date: "2026-11-07", time: "13:30:00Z" },
  Qualifying: { date: "2026-11-07", time: "17:00:00Z" },
};

test("le sessioni escono in ordine, con la gara per ultima", () => {
  const s = costruisciSessioni(gara);
  assert.deepEqual(s.map((x) => x.nome), ["Prove libere 1", "Prove libere 2", "Prove libere 3", "Qualifiche", "Gara"]);
  assert.equal(s.at(-1).quando, "2026-11-08T17:00:00Z");
});

test("un weekend con la sprint ha le sue sessioni al posto giusto", () => {
  const s = costruisciSessioni({ date: "2026-05-03", time: "19:00:00Z", FirstPractice: { date: "2026-05-01", time: "16:30:00Z" }, SprintQualifying: { date: "2026-05-01", time: "20:30:00Z" }, Sprint: { date: "2026-05-02", time: "16:00:00Z" }, Qualifying: { date: "2026-05-02", time: "20:00:00Z" } });
  assert.deepEqual(s.map((x) => x.nome), ["Prove libere 1", "Qualifiche sprint", "Sprint", "Qualifiche", "Gara"]);
});

test("quali sono fatte, quale è la prossima", () => {
  const s = statoSessioni(costruisciSessioni(gara), Date.parse("2026-11-06T19:30:00Z"));
  assert.deepEqual(s.map((x) => x.stato), ["fatta", "prossima", "dopo", "dopo", "dopo"]);
  const dopoTutto = statoSessioni(costruisciSessioni(gara), Date.parse("2026-11-09T00:00:00Z"));
  assert.ok(dopoTutto.every((x) => x.stato === "fatta"));
});

test("raggruppate per giorno nel fuso di Roma; senza dati non si rompe", () => {
  const g = perGiorno(costruisciSessioni(gara));
  assert.deepEqual(g.map((x) => [x.giorno, x.sessioni.length]), [["2026-11-06", 2], ["2026-11-07", 2], ["2026-11-08", 1]]);
  assert.deepEqual(costruisciSessioni(null), []);
  assert.deepEqual(perGiorno(undefined), []);
});
