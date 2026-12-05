import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizza, chiaveEsercente, categoriaImparata, imparaCategoria, dimenticaRegola } from "../lib/categorieImparate.js";

const nota = (p) => ["pizza", "caffe", "cena", "benzina"].includes(p);   // finto "già riconosciuta dalle parole fisse"

test("normalizza: accenti, numeri e simboli", () => {
  assert.equal(normalizza("Caffè da Gino 1,50 €"), "caffe da gino");
  assert.equal(normalizza("  PIZZA!!  12 "), "pizza");
});

test("la parola che distingue l'esercente: la più lunga non già nota", () => {
  assert.equal(chiaveEsercente("pizza da Gino 15 euro", nota), "gino");
  assert.equal(chiaveEsercente("Trattoria Da Mario", nota), "trattoria");
  assert.equal(chiaveEsercente("caffe", nota), "caffe");                 // tutte note: l'intera descrizione
  assert.equal(chiaveEsercente("12 euro", nota), null);
});

test("impara dopo una correzione e la applica alle spese simili", () => {
  let regole = imparaCategoria([], "pizza da Gino 15 euro", "🍽 Fuori casa", nota);
  assert.deepEqual(regole, [{ chiave: "gino", categoria: "🍽 Fuori casa", n: 1 }]);
  assert.equal(categoriaImparata("Gino pranzo", regole), "🍽 Fuori casa");
  assert.equal(categoriaImparata("regalo per Gina", regole), null);
  assert.equal(categoriaImparata("", regole), null);
});

test("riconfermare aumenta n, cambiare idea sostituisce la categoria", () => {
  let r = imparaCategoria([], "Gino", "🍽 Fuori casa", nota);
  r = imparaCategoria(r, "gino sera", "🍽 Fuori casa", nota);
  assert.equal(r[0].n, 2);
  r = imparaCategoria(r, "gino", "🛒 Spesa", nota);
  assert.deepEqual(r, [{ chiave: "gino", categoria: "🛒 Spesa", n: 1 }]);
});

test("vince la regola con la chiave più lunga e si può dimenticare", () => {
  const r = [{ chiave: "amazon", categoria: "👕 Shopping", n: 1 }, { chiave: "amazon prime", categoria: "📱 Abbonamenti", n: 1 }];
  assert.equal(categoriaImparata("amazon prime video", r), "📱 Abbonamenti");
  assert.equal(categoriaImparata("amazon libri", r), "👕 Shopping");
  assert.deepEqual(dimenticaRegola(r, "amazon prime").map((x) => x.chiave), ["amazon"]);
});

test("non supera il massimo di regole: restano le più usate", () => {
  let r = [];
  for (let i = 0; i < 205; i++) r = imparaCategoria(r, `negozio${String.fromCharCode(97 + (i % 26))}${i}x`, "🧾 Altro", () => false);
  assert.ok(r.length <= 200);
});

test("una regola non scatta dentro un'altra parola (pane ≠ panetteria), sì su piccole varianti", () => {
  const r = [{ chiave: "pane", categoria: "🛒 Spesa", n: 1 }, { chiave: "gino", categoria: "🍽 Fuori casa", n: 1 }];
  assert.equal(categoriaImparata("panetteria sotto casa", r), null);
  assert.equal(categoriaImparata("pane e latte", r), "🛒 Spesa");
  assert.equal(categoriaImparata("da ginos stasera", r), "🍽 Fuori casa");
});
