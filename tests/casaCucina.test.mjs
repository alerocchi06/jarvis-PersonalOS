// La casa segue l'ora a tavola: all'ora dei pasti chi non lavora va volentieri in cucina.
import { test } from "node:test";
import assert from "node:assert/strict";
import { oraDiCucina, makeChar, stepChar, roomAt } from "../lib/casaPixel.js";

test("le ore dei pasti", () => {
  for (const h of [7, 8.5, 12, 13.9, 19.5, 21]) assert.ok(oraDiCucina(h), `${h} è ora di mangiare`);
  for (const h of [0, 6.9, 9, 11.9, 14, 16, 19.4, 21.5, 23]) assert.ok(!oraDiCucina(h), `${h} non lo è`);
});

test("a pranzo chi è a riposo va in cucina; fuori dai pasti no", () => {
  const rng = () => 0.1;   // sempre il primo ramo possibile
  const vaInCucina = (cucina) => {
    const ch = makeChar("ricerca", rng);
    ch.timer = 0;
    stepChar(ch, 0.01, undefined, { rng, night: 0, chars: {}, cucina });
    const meta = ch.plan.find((p) => p.goto)?.goto;
    return meta ? roomAt(meta.x, meta.y) === "cucina" : false;
  };
  assert.ok(vaInCucina(true), "all'ora dei pasti la prima meta è la cucina");
  assert.ok(!vaInCucina(false), "fuori dai pasti con rng basso resta a passeggio nella propria stanza");
});

test("chi lavora non va in cucina nemmeno all'ora dei pasti", () => {
  const ch = makeChar("ricerca", () => 0.1);
  stepChar(ch, 0.01, "work", { rng: () => 0.1, night: 0, chars: {}, cucina: true });
  assert.ok(ch.pathKey === "work" || ch.state === "work");
});
