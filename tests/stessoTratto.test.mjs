import { test } from "node:test";
import assert from "node:assert/strict";
import { stessoTrattoMeseScorso } from "../lib/date.js";

test("il confronto col mese scorso non sconfina in questo mese", () => {
  const fine = stessoTrattoMeseScorso(new Date(2027, 2, 31, 12));
  assert.deepEqual([fine.getMonth(), fine.getDate()], [1, 28]);
  const dic = stessoTrattoMeseScorso(new Date(2026, 11, 31, 12));
  assert.deepEqual([dic.getMonth(), dic.getDate()], [10, 30]);
  const gen = stessoTrattoMeseScorso(new Date(2027, 0, 8, 12));
  assert.deepEqual([gen.getFullYear(), gen.getMonth(), gen.getDate()], [2026, 11, 8]);
});
