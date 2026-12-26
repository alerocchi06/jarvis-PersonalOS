import test from "node:test";
import assert from "node:assert/strict";
import {
  creaSessioneFocus,
  statoFocus,
  mettiInPausaFocus,
  riprendiFocus,
  formattaMinSec,
} from "../lib/focusTimer.js";

test("focusTimer calcola avanzamento, pausa, ripresa e completamento", () => {
  const t0 = 1_700_000_000_000;
  const s = creaSessioneFocus(25, { etichetta: "Fisica 1", adessoMs: t0 });
  const a10 = statoFocus(s, t0 + 10 * 60_000);
  assert.equal(a10.stato, "in_corso");
  assert.equal(a10.testo, "15:00");
  assert.equal(a10.perc, 40);

  const inPausa = mettiInPausaFocus(s, t0 + 10 * 60_000);
  assert.equal(statoFocus(inPausa, t0 + 20 * 60_000).stato, "pausa");
  assert.equal(statoFocus(inPausa, t0 + 20 * 60_000).testo, "15:00");

  const ripresa = riprendiFocus(inPausa, t0 + 20 * 60_000);
  assert.equal(statoFocus(ripresa, t0 + 35 * 60_000).stato, "finito");
  assert.equal(statoFocus(ripresa, t0 + 35 * 60_000).perc, 100);
  assert.equal(formattaMinSec(65_000), "01:05");
});
