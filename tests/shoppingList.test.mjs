import { test } from "node:test";
import assert from "node:assert/strict";
import { weekMealSlots, itemFromParts, aggregate } from "../lib/shoppingList.js";

const dieta = {
  fixed: {
    colazioneSalata: "uova 2 pz",
    colazioneDolce: "latte 200 ml",
    spuntinoMattina: "frutta",
    spuntinoPomeriggioSostanzioso: "panino con uova",
    spuntinoPomeriggioLeggero: "yogurt 150 g",
  },
  weekly: {
    lunedi: { pranzo: "pasta 80 g", cena: "pollo 150 g" },
    martedi: { pranzo: "riso 80 g", cena: "pesce 200 g" },
  },
};

test("i pasti della settimana seguono il calendario palestra", () => {
  const slots = weekMealSlots(dieta, { lunedi: "mattina", martedi: "sera" }, ["domenica", "mercoledi", "giovedi", "venerdi", "sabato"]);
  const testo = (s) => slots.find((x) => x.slot === s)?.text;
  assert.equal(testo("lunedi:colazione"), "uova 2 pz", "si allena la mattina: colazione salata");
  assert.equal(testo("lunedi:spuntinoPomeriggio"), "yogurt 150 g", "mattina: spuntino leggero");
  assert.equal(testo("martedi:colazione"), "latte 200 ml");
  assert.equal(testo("martedi:spuntinoPomeriggio"), "panino con uova", "sera: spuntino sostanzioso");
});

test("un giorno saltato e un pasto vuoto non entrano", () => {
  const slots = weekMealSlots(dieta, {}, ["lunedi"]);
  assert.ok(!slots.some((s) => s.slot.startsWith("lunedi:")));
  const senzaCena = weekMealSlots({ ...dieta, weekly: { lunedi: { pranzo: "pasta", cena: "  " } } }, {}, []);
  assert.ok(!senzaCena.some((s) => s.slot === "lunedi:cena"));
});

test("il totale somma i pasti attivi e ignora quelli tolti", () => {
  const voce = { name: "pollo", partsUnit: "g", parts: [{ slot: "a", min: 150, max: 150 }, { slot: "b", min: 150, max: 150 }, { slot: "c", min: 150, max: 150, off: true }] };
  const r = itemFromParts(voce);
  assert.equal(r.quantity, "300 g");
  assert.equal(r.amount, 300);
  assert.equal(r.inactive, false);
});

test("sopra il mille: kg e l con la virgola", () => {
  assert.equal(itemFromParts({ partsUnit: "g", parts: [{ min: 1500, max: 1500 }] }).quantity, "1,5 kg");
  assert.equal(itemFromParts({ partsUnit: "ml", parts: [{ min: 1000, max: 1000 }] }).quantity, "1 l");
});

test("gli intervalli restano intervalli", () => {
  const r = itemFromParts({ partsUnit: "g", parts: [{ min: 50, max: 100 }, { min: 500, max: 700 }] });
  assert.equal(r.quantity, "550–800 g");
});

test("una parte senza quantità rende la voce 'quantità libera', senza numero", () => {
  const r = itemFromParts({ partsUnit: "pz", parts: [{ min: 2, max: 2 }, { min: null, max: null }] });
  assert.equal(r.quantity, "quantità libera");
  assert.equal(r.amount, null);
  assert.equal(r.unit, null);
});

test("senza pasti attivi la voce è inattiva", () => {
  assert.equal(itemFromParts({ partsUnit: "g", parts: [{ min: 100, max: 100, off: true }] }).inactive, true);
});

test("aggregate: somma lo stesso prodotto tra i pasti e toglie la verdura libera", () => {
  const slots = [{ slot: "lunedi:cena", text: "pollo e verdure" }, { slot: "martedi:cena", text: "pollo e verdure" }];
  const letto = {
    1: [
      { name: "Petto di pollo", amount: 150, unit: "g", category: "carne" },
      { name: "verdure a scelta libera", amount: null, unit: "g", category: "frutta e verdura" },
      { name: "zucchine", amount: 200, unit: "g", category: "frutta e verdura" },
    ],
  };
  const lista = aggregate(slots, letto, ["pollo e verdure"]);
  assert.deepEqual(lista.map((x) => x.name).sort(), ["petto di pollo", "zucchine"]);
  const pollo = lista.find((x) => x.name === "petto di pollo");
  assert.equal(pollo.quantity, "300 g", "due cene: 2 × 150 g");
  assert.equal(pollo.category, "carne");
});

test("aggregate: reparto o unità sconosciuti ripiegano su valori sicuri", () => {
  const lista = aggregate([{ slot: "x", text: "t" }], { 1: [{ name: "boh", amount: 3, unit: "litri", category: "inventato" }, { name: "  " }, null] }, ["t"]);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].category, "pasta e simili");
  assert.equal(lista[0].quantity, "3 pz");
});

import { testiMancanti, risposteComplete } from "../lib/shoppingList.js";
test("la memoria delle risposte: il modello è chiamato solo per i testi nuovi", () => {
  const testi = ["latte 200 ml", "uova 2 pz", "frutta"];
  const cache = { "1|latte 200 ml": [{ name: "latte", amount: 200, unit: "ml" }], "1|frutta": [] };
  assert.deepEqual(testiMancanti(testi, cache), ["uova 2 pz"]);
  assert.deepEqual(testiMancanti(testi, {}), testi);
  // un pasto libero salvato come lista vuota è una risposta valida: non si richiede di nuovo
  assert.equal(testiMancanti(["frutta"], cache).length, 0);
});
test("le risposte salvate e quelle nuove si uniscono nell'ordine dei testi", () => {
  const testi = ["latte 200 ml", "uova 2 pz"];
  const cache = { "1|latte 200 ml": [{ name: "latte", amount: 200, unit: "ml" }] };
  const nuove = { "1|uova 2 pz": [{ name: "uova", amount: 2, unit: "pz" }] };
  const r = risposteComplete(testi, cache, nuove);
  assert.equal(r["1"][0].name, "latte");
  assert.equal(r["2"][0].name, "uova");
});

test("grammi e pezzi dello stesso prodotto non si sommano fra loro", () => {
  const slots = [{ slot: "lunedi:colazione", text: "a" }, { slot: "martedi:colazione", text: "b" }, { slot: "mercoledi:colazione", text: "c" }];
  const letto = {
    1: [{ name: "yogurt", amount: 125, unit: "g", category: "frigo" }],
    2: [{ name: "yogurt", amount: 1, unit: "pz", category: "frigo" }],
    3: [{ name: "yogurt", amount: null, unit: "g", category: "frigo" }],
  };
  const lista = aggregate(slots.slice(0, 2), letto, ["a", "b"]);
  assert.deepEqual(lista.map((x) => [x.name, x.quantity]), [["yogurt", "125 g"], ["yogurt", "1 pz"]]);
  // una volta senza numero: resta "quantità libera", senza doppioni
  const conLibera = aggregate([slots[0], slots[2]], { 1: letto[1], 2: letto[3] }, ["a", "c"]);
  assert.deepEqual(conLibera.map((x) => x.quantity), ["quantità libera"]);
});
