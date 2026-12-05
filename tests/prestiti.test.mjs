import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiPrestito, testoNota, prestitiDalleNote, prestitoDaChiudere, giorniDa } from "../lib/prestiti.js";

test("riconosce i prestiti dati e ricevuti", () => {
  assert.deepEqual(leggiPrestito("ho prestato il caricatore a Giulia"), { azione: "presta", tipo: "dato", cosa: "caricatore", chi: "Giulia" });
  assert.deepEqual(leggiPrestito("Prestato il libro di Fisica a Marco Rossi."), { azione: "presta", tipo: "dato", cosa: "libro di Fisica", chi: "Marco Rossi" });
  assert.deepEqual(leggiPrestito("il trapano l'ho prestato a Luca"), { azione: "presta", tipo: "dato", cosa: "trapano", chi: "Luca" });
  assert.deepEqual(leggiPrestito("Marco mi ha prestato la bici"), { azione: "presta", tipo: "preso", cosa: "bici", chi: "Marco" });
  assert.deepEqual(leggiPrestito("mi sono fatto prestare gli appunti da Anna"), { azione: "presta", tipo: "preso", cosa: "appunti", chi: "Anna" });
});

test("riconosce le restituzioni", () => {
  assert.deepEqual(leggiPrestito("Giulia mi ha ridato il caricatore"), { azione: "rende", tipo: "dato", cosa: "caricatore", chi: "Giulia" });
  assert.deepEqual(leggiPrestito("ho restituito la bici a Marco"), { azione: "rende", tipo: "preso", cosa: "bici", chi: "Marco" });
});

test("non scambia per prestiti le frasi normali o con dei soldi", () => {
  for (const f of ["ho prestato 20 euro a Marco", "devo chiamare Giulia", "comprare il caricatore", "Marco mi deve 15 euro", "prestare attenzione a lezione"]) {
    assert.equal(leggiPrestito(f), null, f);
  }
});

test("note, prestiti aperti e quale si chiude con una restituzione", () => {
  const aperti = prestitiDalleNote([
    { id: "1", text: testoNota({ tipo: "dato", cosa: "caricatore del telefono", chi: "Giulia" }), createdAt: "2026-11-20T10:00:00Z" },
    { id: "2", text: testoNota({ tipo: "preso", cosa: "bici", chi: "Marco" }), createdAt: "2026-12-01T10:00:00Z" },
    { id: "3", text: "una nota rotta" },
  ]);
  assert.equal(aperti.length, 2);
  assert.equal(prestitoDaChiudere(aperti, { tipo: "dato", cosa: "caricatore", chi: "giulia" })?.id, "1", "la cosa contenuta basta, la persona senza maiuscole");
  assert.equal(prestitoDaChiudere(aperti, { tipo: "dato", cosa: "bici", chi: "Marco" }), null, "tipo diverso: non si chiude");
  assert.equal(giorniDa("2026-11-20T10:00:00Z", Date.parse("2026-12-05T12:00:00Z")), 15);
});

test("revisione: 'Marco ha il mio caricatore' è un prestito, 'Marco ha la febbre' no; date illeggibili", () => {
  assert.deepEqual(leggiPrestito("Marco ha il mio caricatore"), { azione: "presta", tipo: "dato", cosa: "caricatore", chi: "Marco" });
  assert.deepEqual(leggiPrestito("Giulia ha la mia felpa"), { azione: "presta", tipo: "dato", cosa: "felpa", chi: "Giulia" });
  assert.equal(leggiPrestito("Marco ha la febbre"), null);
  assert.equal(giorniDa("non una data", Date.now()), null);
});
