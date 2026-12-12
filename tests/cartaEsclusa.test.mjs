import test from "node:test";
import assert from "node:assert/strict";
import { conservaStoricoCarta } from "../lib/cartaEsclusa.js";

const vecchie = [
  { name: "Conto", type: "liquidita", value: 500 },
  { name: "Carta di papà", type: "escluso", value: 120, monthKey: "2026-11", history: [{ month: "2026-10", value: 80 }] },
];

test("salvando a mano lo storico della carta esclusa resta", () => {
  const nuove = [{ name: "Conto", type: "liquidita", value: 600 }, { name: "Carta di papà", type: "escluso", value: 120 }];
  const r = conservaStoricoCarta(nuove, vecchie, "2026-12");
  // valore non toccato: resta il totale di novembre, che la prossima spesa archivierà
  assert.deepEqual(r[1], { name: "Carta di papà", type: "escluso", value: 120, monthKey: "2026-11", history: [{ month: "2026-10", value: 80 }] });
  assert.deepEqual(r[0], nuove[0]);
});

test("se cambio il valore in un mese nuovo, quello vecchio va nello storico", () => {
  const r = conservaStoricoCarta([{ name: "carta di papà ", type: "escluso", value: 0 }], vecchie, "2026-12");
  assert.equal(r[0].monthKey, "2026-12");
  assert.deepEqual(r[0].history, [{ month: "2026-11", value: 120 }, { month: "2026-10", value: 80 }]);
});

test("una carta nuova non eredita lo storico di un'altra", () => {
  const nuove = [{ name: "Buoni", type: "escluso", value: 10 }, { name: "Altro", type: "escluso", value: 1 }];
  assert.deepEqual(conservaStoricoCarta(nuove, vecchie, "2026-12"), nuove);
});

test("carta rinominata, unica esclusa prima e dopo: lo storico la segue", () => {
  const r = conservaStoricoCarta([{ name: "Carta mamma", type: "escluso", value: 120 }], vecchie, "2026-12");
  assert.equal(r[0].history.length, 1);
  assert.equal(r[0].name, "Carta mamma");
});
