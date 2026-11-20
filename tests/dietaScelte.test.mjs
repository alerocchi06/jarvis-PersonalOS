import test from "node:test";
import assert from "node:assert/strict";
import { partiPasto, haScelte, scelteComplete, testoDelPasto } from "../lib/dietaScelte.js";

test("senza alternative resta com'è", () => {
  assert.equal(haScelte("Pasta 80g con pomodoro, verdure"), false);
  assert.equal(testoDelPasto("Pasta 80g con pomodoro, verdure"), "Pasta 80g con pomodoro, verdure");
});
test("oppure e o dividono le alternative", () => {
  const p = partiPasto("Yogurt greco; frutta oppure 2 fette biscottate");
  assert.equal(p.length, 2);
  assert.equal(p[0].fisso, "Yogurt greco");
  assert.deepEqual(p[1].opzioni, ["frutta", "2 fette biscottate"]);
  assert.equal(partiPasto("Riso o pasta 80g")[0].opzioni.length, 2);
});
test("un segmento che inizia con oppure è alternativa del precedente", () => {
  assert.deepEqual(partiPasto("Pollo 150g, oppure merluzzo 200g")[0].opzioni, ["Pollo 150g", "merluzzo 200g"]);
});
test("le parentesi non si dividono", () => {
  assert.equal(haScelte("Pane (integrale o di segale) con olio"), false);
});
test("il testo contiene solo la scelta", () => {
  const t = "Pasta 80g, oppure riso 80g; insalata";
  const p = partiPasto(t);
  assert.equal(scelteComplete(p, {}), false);
  assert.equal(scelteComplete(p, { 0: 1 }), true);
  assert.equal(testoDelPasto(t, { 0: 1 }), "riso 80g; insalata");
});

const COLAZIONE = "Latte parzialmente scremato 150gr o yogurt bianco magro 125gr con 4 Fette biscottate integrali o pane integrale 40gr con velo di marmellata o miele oppure 6 biscotti secchi ai cereali integrali (non frollini) oppure cereali integrali 40gr + 5 mandorle o 3 noci o 4 nocciole oppure pane integrale 50gr con affettato magro 50gr o parmigiano 40gr o ricotta 100gr o tonno 50gr o 1 uovo o salmone affumicato 50gr + verdure a scelta libera";
test("la colazione vera: prima dolce o salata, poi latte o yogurt, poi cosa ci mangi", () => {
  const p = partiPasto(COLAZIONE);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].etichette, ["Dolce", "Salata"]);
  assert.equal(scelteComplete(p, {}), false);
  // dolce: serve latte/yogurt e l'accompagnamento (3 scelte), più eventuali piccole
  assert.equal(scelteComplete(p, { 0: 0 }), false);
  assert.equal(testoDelPasto(COLAZIONE, { 0: 0, "0.0.0": 1, "0.0.1": 1 }), "yogurt bianco magro 125gr con 6 biscotti secchi ai cereali integrali (non frollini)");
  assert.equal(scelteComplete(p, { 0: 0, "0.0.0": 1, "0.0.1": 1 }), true);
  assert.equal(testoDelPasto(COLAZIONE, { 0: 0, "0.0.0": 0, "0.0.1": 2, "0.0.1.2.1": 1 }), "Latte parzialmente scremato 150gr con cereali integrali 40gr + 3 noci");
  assert.equal(testoDelPasto(COLAZIONE, { 0: 0, "0.0.0": 0, "0.0.1": 0, "0.0.1.0.0": 1, "0.0.1.0.1": 1 }), "Latte parzialmente scremato 150gr con pane integrale 40gr con miele");
  // salata
  assert.equal(scelteComplete(p, { 0: 1, "0.1.1": 4 }), true);
  assert.equal(testoDelPasto(COLAZIONE, { 0: 1, "0.1.1": 4 }), "pane integrale 50gr con 1 uovo + verdure a scelta libera");
});
test("gli spuntini non hanno scelte", () => {
  const t = "Frutta fresca 100gr + 5 mandorle o 3 noci o 4 nocciole";
  assert.equal(haScelte(t, "spuntinoMattina"), false);
  assert.equal(testoDelPasto(t, {}, "spuntinoPomeriggio"), t);
});
