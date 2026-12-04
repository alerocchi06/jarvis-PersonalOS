import { test } from "node:test";
import assert from "node:assert/strict";
import { pianoStudio } from "../lib/pianoStudio.js";
import { avanzamentoPerMateria } from "../lib/pianoAvanzamento.js";
import { leggiPianoScritto } from "../lib/pianoScritto.js";
import { applicaOperazione, materiaDelPiano } from "../lib/pianoStudioModifica.js";

const M = (materia, testo, fascia) => ({ materia, testo, ...(fascia ? { fascia } : {}) });
const materie = [{ nome: "Fisica", giorni: [0, 2, 4] }, { nome: "Analisi1", giorni: [1, 3] }];
const manuali = { "2026-11-16": [M("Fisica", "File 1")], "2026-11-17": [M("Analisi1", "Lez 1")], "2026-11-18": [M("Fisica", "File 2")], "2026-11-20": [M("Fisica", "File 3")] };
const plan = { da: "2026-11-16", a: "2026-11-22", materie, manuali, fatti: { unita: {}, altro: ["manuale|Fisica|2026-11-16|File 1"] } };

test("avanzamento per materia: fatte, da fare (la saltata contata una volta), giorni all'esame, ordine per esame", () => {
  const esami = { Fisica: "2026-11-25", Analisi1: "2026-12-10" };
  const p = pianoStudio({ ...plan, oggi: "2026-11-18", esami });          // Lez 1 del 17 è saltata e scivola avanti
  const av = avanzamentoPerMateria(p, esami, "2026-11-18");
  assert.deepEqual(av.map((x) => x.materia), ["Fisica", "Analisi1"]);
  assert.deepEqual(av[0], { materia: "Fisica", fatte: 1, daFare: 2, nonCiStanno: 0, totale: 3, percento: 33, esame: "2026-11-25", giorniAllEsame: 7 });
  assert.equal(av[1].totale, 1);                                            // non 2: la saltata non si conta due volte
  assert.deepEqual(avanzamentoPerMateria(null), []);
});

test("una voce nuova si aggiunge solo con materia del piano, testo, giorno valido e senza doppioni", () => {
  const ctx = { oggi: "2026-11-17", da: "2026-11-16", fine: "2026-11-25", esami: { Fisica: "2026-11-25" } };
  assert.equal(materiaDelPiano(plan, "analisi"), "Analisi1");
  assert.equal(materiaDelPiano(plan, "Chimica"), null);
  const { plan: p } = applicaOperazione(plan, { tipo: "aggiungi", a: "2026-11-21", materia: "fisica", testo: " File 9 ", fascia: "pomeriggio" }, ctx);
  assert.deepEqual(p.manuali["2026-11-21"], [{ materia: "Fisica", testo: "File 9", fascia: "pomeriggio" }]);
  assert.match(applicaOperazione(p, { tipo: "aggiungi", a: "2026-11-21", materia: "Fisica", testo: "File 9" }, ctx).errore, /c'è già/);
  assert.match(applicaOperazione(plan, { tipo: "aggiungi", a: "2026-11-16", materia: "Fisica", testo: "X" }, ctx).errore, /passato/);
  assert.match(applicaOperazione(plan, { tipo: "aggiungi", a: "2026-11-26", materia: "Fisica", testo: "X" }, ctx).errore, /fuori dal piano|dopo l'esame/);
  assert.match(applicaOperazione(plan, { tipo: "aggiungi", a: "2026-11-21", materia: "Chimica", testo: "X" }, ctx).errore, /non nel piano/);
});

test("un piano scritto incollato diventa voci: date gg/mm, più voci per riga, righe sotto la data, fascia fra parentesi", () => {
  const testo = `25/11 Fisica: File 3; Analisi: pp. 10–20 (pomeriggio)
mer 26/11 - Fisica: File 4
27/11
- Analisi: Lezione pp. 21–30 (mattina)
- Chimica: niente
riga senza data e senza senso
31/11 Fisica: data impossibile
3/1 Fisica: dopo capodanno`;
  const { voci, scartate } = leggiPianoScritto(testo, { ...plan, da: "2026-11-01" });
  assert.deepEqual(voci, [
    { a: "2026-11-25", materia: "Fisica", testo: "File 3", fascia: null },
    { a: "2026-11-25", materia: "Analisi1", testo: "pp. 10–20", fascia: "pomeriggio" },
    { a: "2026-11-26", materia: "Fisica", testo: "File 4", fascia: null },
    { a: "2026-11-27", materia: "Analisi1", testo: "Lezione pp. 21–30", fascia: "mattina" },
    { a: "2027-01-03", materia: "Fisica", testo: "dopo capodanno", fascia: null },
  ]);
  assert.deepEqual(scartate, ["- Chimica: niente", "riga senza data e senza senso", "31/11 Fisica: data impossibile"]);
});
