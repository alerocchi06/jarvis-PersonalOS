import { test } from "node:test";
import assert from "node:assert/strict";
import { applica, pulisci, MAX_LISTE } from "../lib/listeCondivise.js";

test("crea una lista, aggiungi, spunta, togli, svuota le fatte", () => {
  let l = applica([], { tipo: "nuova", id: "L", nome: "  Spesa   casa " }, { adesso: "2026-12-04" });
  assert.deepEqual(l, [{ id: "L", nome: "Spesa casa", creata: "2026-12-04", voci: [] }]);
  l = applica(l, { tipo: "aggiungi", lista: "L", id: "a", testo: "latte" });
  l = applica(l, { tipo: "aggiungi", lista: "L", id: "b", testo: "pane" }, { chi: "Anna" });
  l = applica(l, { tipo: "aggiungi", lista: "L", id: "b", testo: "doppione" });
  assert.deepEqual(l[0].voci.map((v) => [v.testo, v.da]), [["latte", null], ["pane", "Anna"]]);
  l = applica(l, { tipo: "spunta", lista: "L", voce: "a", fatto: true });
  assert.equal(l[0].voci[0].fatto, true);
  l = applica(l, { tipo: "svuota-fatte", lista: "L" });
  assert.deepEqual(l[0].voci.map((v) => v.id), ["b"]);
  l = applica(l, { tipo: "togli", lista: "L", voce: "b" });
  assert.deepEqual(l[0].voci, []);
});

test("un Jarvis collegato usa le liste ma non le crea né le elimina", () => {
  const l = applica([], { tipo: "nuova", id: "L", nome: "Spesa" });
  assert.equal(applica(l, { tipo: "nuova", id: "M", nome: "Mia" }, { chi: "Anna" }).length, 1);
  assert.equal(applica(l, { tipo: "elimina", lista: "L" }, { chi: "Anna" }).length, 1);
  assert.equal(applica(l, { tipo: "elimina", lista: "L" }).length, 0);
});

test("i limiti e la pulizia di quello che arriva dal database", () => {
  let l = [];
  for (let i = 0; i < MAX_LISTE + 3; i++) l = applica(l, { tipo: "nuova", id: `L${i}`, nome: `lista ${i}` });
  assert.equal(l.length, MAX_LISTE);
  assert.deepEqual(pulisci([{ id: "x" }, { id: "y", nome: "ok", voci: [{ id: 1, testo: "a", fatto: "si" }, { testo: "senza id" }] }]),
    [{ id: "y", nome: "ok", creata: null, voci: [{ id: "1", testo: "a", fatto: false, da: null }] }]);
  assert.deepEqual(applica(l, { tipo: "boh" }), pulisci(l));
});
