import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseReview } from "../lib/reviewFrase.js";

const n = [{ createdAt: "2026-11-01T10:00:00Z" }, { createdAt: "2026-11-05T09:00:00Z" }];
test("note: quante e quanto è recente l'ultima", () => {
  assert.equal(fraseReview(n, "2026-11-06"), "Hai 2 note e idee salvate. L'ultima è di ieri.");
  assert.equal(fraseReview(n, "2026-11-05"), "Hai 2 note e idee salvate. L'ultima è di oggi.");
  assert.equal(fraseReview([n[0]], "2026-11-06"), "Hai 1 nota o idea salvata. L'ultima è di 5 giorni fa.");
  assert.equal(fraseReview([], "2026-11-06"), "Non hai ancora note o idee salvate.");
});
test("la settimana ha la precedenza e le note seguono", () => {
  const w = { current: { tasksDone: 8, spent: 100 }, previous: { tasksDone: 5, spent: 200 } };
  assert.equal(fraseReview(n, "2026-11-06", w), "Hai chiuso più task della settimana scorsa e hai speso di meno. Hai 2 note e idee salvate. L'ultima è di ieri.");
  assert.equal(fraseReview([], "2026-11-06", w), "Hai chiuso più task della settimana scorsa e hai speso di meno.");
  const uguale = { current: { tasksDone: 5, spent: 200 }, previous: { tasksDone: 5, spent: 200 } };
  assert.equal(fraseReview([], "2026-11-06", uguale), "Task chiusi come la settimana scorsa.");
});
