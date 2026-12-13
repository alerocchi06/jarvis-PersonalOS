import { test } from "node:test";
import assert from "node:assert/strict";
import { isDayDone, giornoMeno, computeStreak, computeBestStreak, computeSettimana } from "../lib/streakLogica.js";

const fatto = { habits: { allenamento: true } };
const contatore = { habits: { acqua: 3 } };
const vuoto = { habits: { allenamento: false, acqua: 0 } };

test("giornoMeno attraversa cambi mese, anno bisestile e ora legale senza salti", () => {
  assert.equal(giornoMeno("2026-03-01", 1), "2026-02-28");
  assert.equal(giornoMeno("2024-03-01", 1), "2024-02-29");
  assert.equal(giornoMeno("2027-01-01", 1), "2026-12-31");
  assert.equal(giornoMeno("2026-03-30", 2), "2026-03-28"); // cambio ora legale marzo
  assert.equal(giornoMeno("non-valida", 1), null);
});

test("computeStreak: se oggi non è ancora segnato parte da ieri; se manca anche ieri vale 0", () => {
  const logs = {
    "2026-12-10": fatto,
    "2026-12-11": contatore,
    "2026-12-12": fatto,
  };
  assert.equal(computeStreak(logs, "2026-12-13"), 3); // oggi non ancora fatto → mantiene i 3 fino a ieri
  assert.equal(computeStreak({ ...logs, "2026-12-13": fatto }, "2026-12-13"), 4);
  assert.equal(computeStreak({ "2026-12-10": fatto, "2026-12-12": vuoto }, "2026-12-13"), 0);
  assert.equal(computeStreak({}, "2026-12-13"), 0);
  assert.equal(isDayDone(vuoto), false);
});

test("computeBestStreak e computeSettimana contano record e costanza su 7 giorni", () => {
  const logs = {
    "2026-12-01": fatto,
    "2026-12-02": fatto,
    "2026-12-03": fatto,
    "2026-12-04": fatto,
    "2026-12-08": fatto,
    "2026-12-10": contatore,
    "2026-12-12": fatto,
    "2026-12-13": fatto,
  };
  assert.equal(computeBestStreak(logs), 4);
  assert.equal(computeSettimana(logs, "2026-12-13"), 4); // 7..13 dic: 8, 10, 12, 13
});
