import test from "node:test";
import assert from "node:assert/strict";
import { soloCampiVuoti } from "../lib/importVuoto.js";
import { decodifica } from "../lib/news.js";

test("chiavi giuste ma vuote: non è un errore", () => {
  assert.equal(soloCampiVuoti({ weight: "", steps: "  ", sonnoCampioni: "", watchWorkouts: [] }), true);
});
test("nomi sbagliati o un valore presente: non è il caso vuoto", () => {
  assert.equal(soloCampiVuoti({ peso: "" }), false);
  assert.equal(soloCampiVuoti({}), false);
  assert.equal(soloCampiVuoti({ weight: "", steps: "10" }), false);
});
test("le news con le entità codificate due volte tornano leggibili", () => {
  assert.equal(decodifica("dell&amp;#039;esemplare &amp;quot;raro&amp;quot;"), "dell'esemplare \"raro\"");
  assert.equal(decodifica("R&amp;D e Tom &amp; Jerry"), "R&D e Tom & Jerry");
});
