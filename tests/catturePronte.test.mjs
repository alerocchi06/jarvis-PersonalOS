import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizza, ripetute, aggiungiPronta, MAX_PRONTE } from "../lib/catturePronte.js";

test("la stessa frase scritta in modi un po' diversi conta come una", () => {
  assert.equal(normalizza("  Pranzo SOLITO! "), "pranzo solito");
  assert.equal(normalizza("caffè"), normalizza("caffe"));
});

test("le frasi ripetute almeno tre volte, con il giorno se cadono quasi sempre lo stesso", () => {
  const lun = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-17"];   // tre lunedì e un martedì
  const catture = [
    ...lun.map((d) => ({ text: "Spesa Esselunga", createdAt: `${d}T17:00:00.000Z` })),
    { text: "benzina 40", createdAt: "2026-11-03T08:00:00.000Z" },
    { text: "Benzina 40", createdAt: "2026-11-12T08:00:00.000Z" },
    { text: "benzina 40!", createdAt: "2026-11-25T08:00:00.000Z" },
    { text: "una volta sola", createdAt: "2026-11-25T08:00:00.000Z" },
    { text: "ok", createdAt: "2026-11-25T08:00:00.000Z" }, { text: "ok", createdAt: "2026-11-26T08:00:00.000Z" }, { text: "ok", createdAt: "2026-11-27T08:00:00.000Z" },
  ];
  const r = ripetute(catture);
  assert.deepEqual(r.map((x) => [x.testo, x.volte, x.giorno]), [["Spesa Esselunga", 4, "lunedì"], ["benzina 40!", 3, null]]);
  assert.deepEqual(ripetute(catture, { escludi: ["spesa esselunga"] }).map((x) => x.testo), ["benzina 40!"], "quelle già pronte non si ripropongono");
});

test("aggiungere una pronta: in cima, senza doppioni, al massimo otto", () => {
  assert.deepEqual(aggiungiPronta(["benzina 40", "pranzo solito"], "Pranzo solito"), ["Pranzo solito", "benzina 40"]);
  const tante = Array.from({ length: MAX_PRONTE }, (_, i) => `frase ${i}`);
  assert.equal(aggiungiPronta(tante, "nuova").length, MAX_PRONTE);
  assert.deepEqual(aggiungiPronta(["a"], "  "), ["a"]);
});
