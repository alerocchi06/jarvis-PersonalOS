import { test } from "node:test";
import assert from "node:assert/strict";
import { fasciaPasto } from "../lib/fasciaPasto.js";

const alle = (h) => new Date(2026, 11, 6, h, 30).toISOString();

test("la fascia del pasto: prima la dieta, poi l'ora", () => {
  assert.equal(fasciaPasto({ dietMealKey: "pranzo", time: alle(0) }), "pranzo");
  assert.equal(fasciaPasto({ dietMealKey: "spuntinoPomeriggio", time: alle(0) }), "spuntino");
  assert.equal(fasciaPasto({ dietMealKey: "cena", time: alle(8) }), "cena");
  assert.equal(fasciaPasto({ time: alle(8) }), "colazione");
  assert.equal(fasciaPasto({ time: alle(13) }), "pranzo");
  assert.equal(fasciaPasto({ time: alle(17) }), "spuntino");
  assert.equal(fasciaPasto({ time: alle(21) }), "cena");
  assert.equal(fasciaPasto({ time: alle(1) }), "cena");
  assert.equal(fasciaPasto({}), "spuntino");
});
