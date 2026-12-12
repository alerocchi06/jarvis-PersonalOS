// Banca: se i movimenti sono salvati ma le spese no, il segno "già visto" va tolto, altrimenti non tornano mai più.
import { test } from "node:test";
import assert from "node:assert/strict";
import { oRitira } from "../lib/oRitira.js";

test("se il secondo passo fallisce il primo si ritira e l'errore arriva a chi ha chiamato", async () => {
  let ritirato = false;
  await assert.rejects(oRitira(async () => { throw new Error("database"); }, async () => { ritirato = true; }), /database/);
  assert.equal(ritirato, true);
});

test("se va bene non si ritira niente; un ritiro fallito non nasconde l'errore vero", async () => {
  assert.equal(await oRitira(async () => 7, async () => { throw new Error("no"); }), 7);
  await assert.rejects(oRitira(async () => { throw new Error("vero"); }, async () => { throw new Error("altro"); }), /vero/);
});

test("lo stesso movimento dà sempre lo stesso id di spesa (riprovando non si raddoppia)", async () => {
  const { idStabile } = await import("../lib/oRitira.js");
  assert.equal(idStabile("conto:tx1"), idStabile("conto:tx1"));
  assert.notEqual(idStabile("conto:tx1"), idStabile("conto:tx2"));
  assert.match(idStabile("conto:tx1"), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});
