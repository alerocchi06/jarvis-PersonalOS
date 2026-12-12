import { test } from "node:test";
import assert from "node:assert/strict";
import { creaLoopGuard } from "../lib/loopGuard.js";

test("loopGuard lascia passare chiamate diverse e blocca chiamate identiche ripetute", () => {
  const g = creaLoopGuard({ maxIdentiche: 2 });
  assert.equal(g.controlla("calendario", { giorni: 7 }).bloccato, false);
  assert.equal(g.controlla("task_aperti", {}).bloccato, false);
  // Stessa chiamata con chiavi in ordine diverso → identica → bloccata!
  const dup = g.controlla("calendario", { giorni: 7 });
  assert.equal(dup.bloccato, true);
  assert.match(dup.motivo, /ripetuta/i);
});

test("loopGuard rileva ping-pong A-B-A-B tra due strumenti", () => {
  const g = creaLoopGuard({ maxIdentiche: 4 });
  assert.equal(g.controlla("cerca_email", { q: "poli" }).bloccato, false);
  assert.equal(g.controlla("calendario", { giorni: 3 }).bloccato, false);
  assert.equal(g.controlla("cerca_email", { q: "poli" }).bloccato, false);
  const pp = g.controlla("calendario", { giorni: 3 });
  assert.equal(pp.bloccato, true);
  assert.match(pp.motivo, /ciclo/i);
});

test("loopGuard permette chiamate allo stesso strumento con argomenti diversi", () => {
  const g = creaLoopGuard({ maxIdentiche: 2 });
  assert.equal(g.controlla("leggi_email", { id: "aaa111" }).bloccato, false);
  assert.equal(g.controlla("leggi_email", { id: "bbb222" }).bloccato, false);
  assert.equal(g.controlla("leggi_email", { id: "ccc333" }).bloccato, false);
});
