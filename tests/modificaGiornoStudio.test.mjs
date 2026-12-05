import test from "node:test";
import assert from "node:assert/strict";
import { validaModificaGiorno, descriviModificaGiorno, applicaModificaGiorno } from "../lib/modificaGiornoStudio.js";

const plan = { da: "2026-11-10", a: "2026-12-20", materie: [{ nome: "Analisi" }, { nome: "Fisica" }], manuali: { "2026-11-12": [{ materia: "Analisi", testo: "limiti" }] }, fatti: { unita: { x: 1 } } };

test("una giornata valida: le materie si riconoscono senza badare alle maiuscole", () => {
  const v = validaModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "analisi", testo: " integrali ", fascia: "mattina" }, { materia: "Fisica", testo: "esercizi" }] }, plan);
  assert.deepEqual(v, { giorno: "2026-11-13", voci: [{ materia: "Analisi", testo: "integrali", fascia: "mattina" }, { materia: "Fisica", testo: "esercizi" }] });
});

test("rifiuta: piano automatico, giorno fuori periodo o data storta, materia che non c'è, voce senza argomento", () => {
  assert.ok(validaModificaGiorno({ giorno: "2026-11-13", voci: [] }, { ...plan, manuali: null }).errore);
  assert.ok(validaModificaGiorno({ giorno: "2027-03-01", voci: [] }, plan).errore);
  assert.ok(validaModificaGiorno({ giorno: "giovedì", voci: [] }, plan).errore);
  assert.ok(validaModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "Storia", testo: "x" }] }, plan).errore);
  assert.ok(validaModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "Analisi", testo: " " }] }, plan).errore);
  assert.ok(validaModificaGiorno({ giorno: "2026-11-13", voci: Array(13).fill({ materia: "Analisi", testo: "x" }) }, plan).errore);
});

test("l'ultimo esame allunga il periodo valido", () => {
  assert.ok(validaModificaGiorno({ giorno: "2027-01-05", voci: [] }, plan).errore);
  assert.ok(!validaModificaGiorno({ giorno: "2027-01-05", voci: [] }, plan, { Fisica: "2027-01-11" }).errore);
});

test("applica: cambia solo quel giorno, svuotare lo toglie, il piano non torna mai automatico", () => {
  const p = applicaModificaGiorno(plan, { giorno: "2026-11-13", voci: [{ materia: "Fisica", testo: "e" }] });
  assert.deepEqual(Object.keys(p.manuali).sort(), ["2026-11-12", "2026-11-13"]);
  assert.deepEqual(p.fatti, plan.fatti);
  assert.equal(plan.manuali["2026-11-13"], undefined);
  const q = applicaModificaGiorno(plan, { giorno: "2026-11-12", voci: [] });
  assert.ok(Object.keys(q.manuali).length === 1 && q.manuali["2026-11-12"].length === 0);
});

test("il testo del pulsante elenca le voci", () => {
  assert.match(descriviModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "Analisi", testo: "integrali", fascia: "mattina" }] }), /1\. Analisi: integrali \(mattina\)/);
  assert.match(descriviModificaGiorno({ giorno: "2026-11-13", voci: [] }), /svuota/);
});

test("un'abbreviazione vale solo se è di una materia sola (brainstorming 5 dic)", () => {
  const p = { ...plan, materie: [{ nome: "Analisi 1" }, { nome: "Fisica 1" }, { nome: "Fisica 2" }] };
  const una = validaModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "Analisi", testo: "limiti" }] }, p);
  assert.equal(una.voci?.[0].materia, "Analisi 1");
  const due = validaModificaGiorno({ giorno: "2026-11-13", voci: [{ materia: "Fisica", testo: "esercizi" }] }, p);
  assert.match(due.errore || "", /Fisica 1, Fisica 2/, "ambigua: si chiede quale");
});
