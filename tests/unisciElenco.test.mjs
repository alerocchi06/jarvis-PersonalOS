import { test } from "node:test";
import assert from "node:assert/strict";
import { unisciElenco } from "../lib/unisciElenco.js";

test("si applicano solo le differenze: ciò che è cambiato altrove resta", () => {
  const a = { id: "a", nome: "Roma" }, b = { id: "b", nome: "Parigi" }, c = { id: "c", nome: "Londra" };
  const prima = [a, b, c];                                       // la copia della scheda
  const bModificato = { ...b, nome: "Parigi in treno" };
  const nuovo = { id: "d", nome: "Berlino" };
  const dopo = [a, bModificato, nuovo];                          // qui: cambiato b, tolto c, aggiunto d
  const aAltrove = { ...a, nome: "Roma con Edo" };               // altrove: cambiato a, aggiunto e
  const e = { id: "e", nome: "Madrid" };
  const fresca = [aAltrove, b, c, e];
  assert.deepEqual(unisciElenco(prima, dopo, fresca), [aAltrove, bModificato, e, nuovo]);
});

test("senza differenze resta l'elenco del server; elenchi vuoti o mancanti non rompono", () => {
  const x = { id: "x" };
  assert.deepEqual(unisciElenco([x], [x], [x, { id: "y" }]), [x, { id: "y" }]);
  assert.deepEqual(unisciElenco(undefined, [{ id: "n" }], undefined), [{ id: "n" }]);
});
