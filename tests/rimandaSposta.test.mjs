// Spostare a mano un task rimandato a un giorno: la nuova fascia deve restare, non tornare indietro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fasciaEffettiva, tagsDopoSpostamento } from "../lib/rimanda.js";

const OGGI = "2026-12-08";
const task = (fascia, giorno) => ({ fascia, tags: ["casa", `giorno:${giorno}`] });
const dopo = (t, fascia) => fasciaEffettiva({ ...t, fascia, tags: tagsDopoSpostamento(t, fascia, OGGI) }, OGGI);

test("un task rimandato e scaduto, spostato più avanti, ci resta", () => {
  assert.equal(dopo(task("questa-settimana", "2026-12-01"), "più-avanti"), "più-avanti");
});
test("rimandato a oggi, spostato a questa settimana, ci resta", () => {
  assert.equal(dopo(task("questa-settimana", OGGI), "questa-settimana"), "questa-settimana");
});
test("rimandato a un giorno futuro, portato su oggi, resta su oggi", () => {
  assert.equal(dopo(task("più-avanti", "2026-12-20"), "oggi"), "oggi");
});
test("se la fascia scelta va d'accordo con il giorno, il giorno resta", () => {
  const t = task("questa-settimana", "2026-12-10");
  assert.equal(tagsDopoSpostamento(t, "questa-settimana", OGGI), t.tags);
  const scaduto = task("questa-settimana", "2026-12-01");
  assert.equal(tagsDopoSpostamento(scaduto, "in-ritardo", OGGI), scaduto.tags);
});
