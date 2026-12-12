// (8 dic 2026, dagli schermi dell'utente) Trascinando una voce se ne muovevano altre: spostando il tema d'esame dal 21 al 18, il
// ripasso del 16 saltava al 21. Jarvis liberava il posto del giorno in cui la voce era SCRITTA, non di quello in cui si VEDEVA.
import test from "node:test";
import assert from "node:assert/strict";
import { pianoStudio, fattiDopoToggle } from "../lib/pianoStudio.js";
import { applicaOperazione } from "../lib/pianoStudioModifica.js";

const g = (n) => `2026-12-${String(n).padStart(2, "0")}`;
const f = (testo) => [{ materia: "Fisica", testo }];
const materie = [{ nome: "Fisica", giorni: [0, 1, 2, 4, 5] }, { nome: "Algebra", giorni: [6] }];
const esami = { Fisica: "2027-01-15", Algebra: "2027-02-15" };
const ctx = { oggi: g(8), da: g(1), fine: "2027-02-15", esami, liberi: [] };
const piano = () => ({
  da: g(1), a: g(21), materie,
  manuali: {
    [g(4)]: f("File 12 (1-30)"), [g(8)]: f("File 12 (31-54)"), [g(9)]: f("File 13 (1-26)"), [g(11)]: f("File 13 (26-49)"),
    [g(12)]: f("Tema A"), [g(14)]: f("File 13 + riepilogo"), [g(15)]: f("Ripasso formule"), [g(16)]: f("Tema B"),
    [g(20)]: [{ materia: "Algebra", testo: "Sett. 9" }],
  },
});
const calcola = (p) => pianoStudio({ da: p.da, a: p.a, materie: p.materie, manuali: p.manuali, fatti: p.fatti || null, postiTolti: p.postiTolti || null, oggi: g(8), esami, liberi: [] });
// dove si vede ogni voce di Fisica, da oggi in poi
const vista = (p) => Object.fromEntries(Object.entries(calcola(p).giorni).filter(([k]) => k >= g(8)).flatMap(([k, l]) => l.filter((v) => v.materia === "Fisica").map((v) => [v.testo, Number(k.slice(8))])));
const voce = (p, testo) => { for (const [k, l] of Object.entries(calcola(p).giorni)) for (const v of l) if (v.testo === testo && v.stato !== "saltato") return { k, v }; return null; };
const sposta = (p, testo, giorno) => {
  const { k, v } = voce(p, testo);
  const r = applicaOperazione(p, { tipo: "sposta", da: v.origine || k, materia: "Fisica", testo, a: g(giorno) }, ctx);
  assert.equal(r.errore, undefined);
  return r.plan;
};
const soloQuella = (prima, dopo, testo, giorno) => assert.deepEqual(vista(dopo), { ...vista(prima), [testo]: giorno });

test("la partenza è quella dello schermo", () => {
  assert.deepEqual(vista(piano()), { "File 12 (1-30)": 8, "File 12 (31-54)": 9, "File 13 (1-26)": 11, "File 13 (26-49)": 12, "Tema A": 14, "File 13 + riepilogo": 15, "Ripasso formule": 16, "Tema B": 21 });
});

test("spostare il tema dal 21 al 18 muove solo il tema", () => {
  soloQuella(piano(), sposta(piano(), "Tema B", 18), "Tema B", 18);
});

test("anche una voce in mezzo alla fila, e una saltata che si recupera oggi", () => {
  soloQuella(piano(), sposta(piano(), "Tema A", 18), "Tema A", 18);
  soloQuella(piano(), sposta(piano(), "File 12 (1-30)", 19), "File 12 (1-30)", 19);
});

test("spostarla due volte muove sempre solo lei", () => {
  soloQuella(piano(), sposta(sposta(piano(), "Tema B", 18), "Tema B", 17), "Tema B", 17);
});

test("spuntarla dopo averla spostata non muove le altre", () => {
  const p = sposta(piano(), "Tema A", 18);
  const { k, v } = voce(p, "Tema A");
  const fatto = { ...p, fatti: fattiDopoToggle(p.fatti, k, v) };
  assert.deepEqual(vista(fatto), vista(p));
});

test("trascinarla oltre l'ultimo giorno scritto non spinge più in là le altre", () => {
  soloQuella(piano(), sposta(piano(), "Tema A", 22), "Tema A", 22);
});

const togli = (p, testo) => {
  const { k, v } = voce(p, testo);
  const r = applicaOperazione(p, { tipo: "togli", da: v.origine || k, materia: "Fisica", testo }, ctx);
  assert.equal(r.errore, undefined);
  return r.plan;
};
const senzaQuella = (prima, dopo, testo) => {
  const atteso = { ...vista(prima) };
  delete atteso[testo];
  assert.deepEqual(vista(dopo), atteso);
};

test("togliere una voce (in fondo, in mezzo, saltata o già spostata) non sposta le altre", () => {
  senzaQuella(piano(), togli(piano(), "Tema B"), "Tema B");
  senzaQuella(piano(), togli(piano(), "Tema A"), "Tema A");
  senzaQuella(piano(), togli(piano(), "File 12 (1-30)"), "File 12 (1-30)");
  const mossa = sposta(piano(), "Tema A", 18);
  senzaQuella(mossa, togli(mossa, "Tema A"), "Tema A");
  const due = togli(togli(piano(), "Tema A"), "File 13 + riepilogo");
  const atteso = { ...vista(piano()) };
  delete atteso["Tema A"];
  delete atteso["File 13 + riepilogo"];
  assert.deepEqual(vista(due), atteso);
});

test("scambiare due giorni scambia solo le voci visibili in quei due giorni e non muove le altre", () => {
  const p0 = piano();
  const r1 = applicaOperazione(p0, { tipo: "scambia", a: g(14), b: g(16) }, ctx);
  assert.equal(r1.errore, undefined);
  assert.deepEqual(vista(r1.plan), { ...vista(p0), "Tema A": 16, "Ripasso formule": 14 });
  const r2 = applicaOperazione(p0, { tipo: "scambia", a: g(8), b: g(15) }, ctx);
  assert.equal(r2.errore, undefined);
  assert.deepEqual(vista(r2.plan), { ...vista(p0), "File 12 (1-30)": 15, "File 13 + riepilogo": 8 });
  assert.equal(r2.plan.tracce?.[g(4)]?.[0]?.a, g(15));
});

test("spostare un intero giorno muove tutte le sue voci da fare su un altro giorno senza spostare le altre", () => {
  const p0 = piano();
  const r = applicaOperazione(p0, { tipo: "spostaGiorno", da: g(14), a: g(18) }, ctx);
  assert.equal(r.errore, undefined);
  assert.deepEqual(vista(r.plan), { ...vista(p0), "Tema A": 18 });
  // anche il giorno di oggi (che mostra la voce saltata dal 4) si sposta senza toccare le altre
  const r2 = applicaOperazione(p0, { tipo: "spostaGiorno", da: g(8), a: g(19) }, ctx);
  assert.equal(r2.errore, undefined);
  assert.deepEqual(vista(r2.plan), { ...vista(p0), "File 12 (1-30)": 19 });
});
