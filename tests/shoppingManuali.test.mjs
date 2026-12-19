import { test } from "node:test";
import assert from "node:assert/strict";
import { eVoceManualeSpesa, unisciSpesaConManuali } from "../lib/shoppingCategories.js";

test("eVoceManualeSpesa distingue le voci a mano da quelle generate dalla dieta", () => {
  assert.equal(eVoceManualeSpesa({ id: "1", name: "Detersivo", parts: undefined }), true);
  assert.equal(eVoceManualeSpesa({ id: "2", name: "Sapone", parts: [] }), true);
  assert.equal(eVoceManualeSpesa({ id: "3", name: "Pollo", parts: [{ slot: "lunedi:pranzo", min: 150, max: 150 }] }), false);
  assert.equal(eVoceManualeSpesa({ id: "4", name: "   " }), false);
  assert.equal(eVoceManualeSpesa(null), false);
});

test("unisciSpesaConManuali conserva le voci manuali non comprate ed evita duplicati", () => {
  const nuova = [
    { id: "d1", name: "latte", parts: [{ slot: "lunedi:colazione" }], bought: false },
    { id: "d2", name: "petto di pollo", parts: [{ slot: "lunedi:pranzo" }], bought: false },
  ];
  const vecchia = [
    { id: "old-diet", name: "uova", parts: [{ slot: "martedi:cena" }], bought: false },
    { id: "m1", name: "Detersivo piatti", quantity: "1", bought: false },
    { id: "m2", name: "  Latte ", quantity: "", bought: false }, // già nella nuova lista -> non duplicare
    { id: "m3", name: "Dentifricio", bought: true }, // già comprato -> non riportare
    { id: "m4", name: "Carta forno", bought: false, inStock: true }, // a mano ma segnata già in casa -> resta
    { id: "m5", name: "detersivo   piatti", bought: false }, // duplicato manuale -> solo uno
  ];

  const esito = unisciSpesaConManuali(nuova, vecchia);
  assert.deepEqual(esito.map((x) => x.name), ["latte", "petto di pollo", "Detersivo piatti", "Carta forno"]);
});

test("unisciSpesaConManuali gestisce liste vuote o mancanti senza errori", () => {
  assert.deepEqual(unisciSpesaConManuali(), []);
  assert.deepEqual(unisciSpesaConManuali(null, [{ id: "1", name: "Sale", bought: false }]).map((x) => x.name), ["Sale"]);
  assert.deepEqual(unisciSpesaConManuali([{ id: "d1", name: "Pasta", parts: [{}] }], null).map((x) => x.name), ["Pasta"]);
});
