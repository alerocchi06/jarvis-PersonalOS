import { test } from "node:test";
import assert from "node:assert/strict";
import { statoBatteria } from "../lib/batteriaMac.js";

test("statoBatteria attiva allarme sotto il 20% solo quando non è in carica", () => {
  const scarica = statoBatteria({ percentuale: 16, inCarica: false });
  assert.equal(scarica.allarme, true);
  assert.equal(scarica.livello, "bassa");
  assert.equal(scarica.etichetta, "Batteria 16%");

  const critica = statoBatteria({ percentuale: 8, inCarica: false });
  assert.equal(critica.allarme, true);
  assert.equal(critica.livello, "critica");

  const carica = statoBatteria({ percentuale: 14, inCarica: true });
  assert.equal(carica.allarme, false);
  assert.equal(carica.livello, "ok");
  assert.equal(carica.etichetta, "In carica 14%");

  const piena = statoBatteria({ percentuale: 75, inCarica: false });
  assert.equal(piena.allarme, false);
  assert.equal(piena.livello, "ok");
});

test("statoBatteria gestisce valori fuori scala o mancanti", () => {
  assert.equal(statoBatteria(null), null);
  assert.equal(statoBatteria({ percentuale: NaN }), null);
  assert.equal(statoBatteria({ percentuale: 140, inCarica: false }).percentuale, 100);
  assert.equal(statoBatteria({ percentuale: -5, inCarica: false }).percentuale, 0);
});
