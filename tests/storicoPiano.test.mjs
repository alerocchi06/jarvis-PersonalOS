import test from "node:test";
import assert from "node:assert/strict";
import { proteggiPiano, applicaOperazioni } from "../lib/pianoStudioModifica.js";

const piano = { da: "2026-12-01", a: "2026-12-30", materie: [{ nome: "Fisica" }], manuali: { "2026-12-18": [{ materia: "Fisica", testo: "A" }] }, fatti: { altro: ["A"] } };
const uni = { studyPlan: piano, exams: ["orale"] };
const salva = (u, p) => proteggiPiano(u, { ...u, studyPlan: p }, u.studyPlan, 123);
const op = { tipo: "aggiungi", daIncolla: true, materia: "Fisica", testo: "B", a: "2026-12-18" };
const ctx = { oggi: "2026-12-17", da: piano.da, fine: piano.a };

test("elimina e ripristina anche dopo la riapertura, tenendo gli esami attuali", () => {
  const vuoto = JSON.parse(JSON.stringify(salva(uni, null)));
  vuoto.exams = ["nuovo"];
  const r = salva(vuoto, vuoto.storicoPiano[0].piano);
  assert.deepEqual(r.studyPlan, piano);
  assert.deepEqual(r.exams, ["nuovo"]);
});
test("ripristinare conserva anche la versione sostituita", () => {
  const automatico = { ...piano, manuali: null };
  const u = salva(uni, automatico);
  assert.deepEqual(salva(u, piano).storicoPiano[0].piano, automatico);
});
test("le spunte non consumano lo storico e la copia contiene le spunte fresche", () => {
  const u = salva(uni, { ...piano, fatti: {} });
  assert.equal(u.storicoPiano, undefined);
  assert.deepEqual(salva(u, null).storicoPiano[0].piano.fatti, {});
});
test("massimo cinque copie senza storico annidato", () => {
  let u = uni;
  for (let i=0; i<9; i++) u = salva(u, { ...piano, giorniRipasso: i });
  assert.deepEqual(u.storicoPiano.map(x => x.piano.giorniRipasso), [7,6,5,4,3]);
});
test("rifiuta la cancellazione da una schermata vecchia", () => {
  assert.throws(() => proteggiPiano(uni, { studyPlan: null }, null, 123), /cambiato/);
});
test("incollare su automatico crea una bozza manuale senza alterare la base", () => {
  const base = { ...piano, manuali: null };
  assert.equal(applicaOperazioni(base, [op], ctx).plan.manuali[op.a][0].testo, "B");
  assert.equal(base.manuali, null);
  assert.ok(applicaOperazioni(base, [{ ...op, daIncolla: false }], ctx).errore);
});
test("incollare aggiunge senza sostituire, i duplicati non entrano", () => {
  const r = applicaOperazioni(piano, [op], ctx);
  assert.deepEqual(r.plan.manuali[op.a].map(v => v.testo), ["A","B"]);
  assert.ok(applicaOperazioni(piano, [op, op], ctx).errore);
  assert.equal(piano.manuali[op.a].length, 1);
});
