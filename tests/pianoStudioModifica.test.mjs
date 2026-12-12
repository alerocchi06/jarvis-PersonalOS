import { test } from "node:test";
import assert from "node:assert/strict";
import { pianoStudio, studioDelGiorno } from "../lib/pianoStudio.js";
import { applicaOperazione, applicaOperazioni, puoSpostare, intervalloDelTesto, partiDelTesto, chiaveOrario, orarioDi, conOrario, descriviOperazione, elencoDelTesto, partiDellElenco, potaTracce } from "../lib/pianoStudioModifica.js";
import { applicaModificaGiorno } from "../lib/modificaGiornoStudio.js";

// un piccolo calendario scritto a mano, dati inventati (lunedì 16 → domenica 22 novembre 2026)
const M = (materia, testo, fascia) => ({ materia, testo, ...(fascia ? { fascia } : {}) });
const base = () => ({
  da: "2026-11-16", a: "2026-11-22",
  materie: [{ nome: "Fisica", giorni: [0, 2, 4] }, { nome: "Analisi", giorni: [1, 3] }],
  manuali: {
    "2026-11-16": [M("Fisica", "File 1", "mattina")],
    "2026-11-17": [M("Analisi", "Lezione pp. 10–30", "pomeriggio")],
    "2026-11-18": [M("Fisica", "File 2", "mattina")],
    "2026-11-20": [M("Fisica", "File 3", "mattina")],
  },
  fatti: { unita: {}, altro: [] },
});
const testi = (p, k) => (p.giorni[k] || []).filter((v) => v.tipo !== "lezione").map((v) => v.testo);
const calcola = (plan, oggi) => pianoStudio({ ...plan, oggi, esami: { Fisica: "2026-11-25", Analisi: "2026-11-26" } });

test("spostare una voce la porta nel giorno scelto e ce la tiene, anche se altre voci scorrono", () => {
  const { plan } = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-18", materia: "Fisica", testo: "File 2", a: "2026-11-21", fascia: "pomeriggio" }, { oggi: "2026-11-16" });
  assert.deepEqual(plan.manuali["2026-11-18"], []);
  assert.deepEqual(plan.manuali["2026-11-21"], [{ materia: "Fisica", testo: "File 2", fascia: "pomeriggio", fisso: true, postoSpostato: { visto: "2026-11-18", vistoFascia: "mattina", da: "2026-11-18", daFascia: "mattina" } }]);
  // oggi 18 e File 1 saltato: la fila di Fisica scorre (File 1 prende il posto del 20), ma File 2 resta sabato 21
  const p = calcola(plan, "2026-11-18");
  assert.deepEqual(testi(p, "2026-11-21"), ["File 2"]);
  assert.deepEqual(testi(p, "2026-11-20"), ["File 1"]);
});

test("una voce fissata che non viene fatta torna in fila e scivola come le altre", () => {
  const { plan } = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-18", materia: "Fisica", testo: "File 2", a: "2026-11-19" }, { oggi: "2026-11-16" });
  const p = calcola(plan, "2026-11-20");
  const dopo = Object.entries(p.giorni).filter(([k, vs]) => k >= "2026-11-20" && vs.some((v) => v.testo === "File 2")).map(([k]) => k);
  assert.equal(dopo.length, 1);                                   // si vede una volta sola, più avanti
  assert.ok(testi(p, "2026-11-19").includes("File 2"));            // e il 19 resta come "saltato"
});

test("non si sposta nel passato, in un giorno libero, dal giorno dell'esame in poi o fuori dal piano", () => {
  const ctx = { oggi: "2026-11-18", da: "2026-11-16", fine: "2026-11-26", liberi: ["2026-11-21"], esami: { Fisica: "2026-11-25" } };
  const v = { materia: "Fisica" };
  assert.equal(puoSpostare(v, "2026-11-17", ctx), "Giorno passato");
  assert.equal(puoSpostare(v, "2026-11-21", ctx), "Giorno libero");
  assert.equal(puoSpostare(v, "2026-11-25", ctx), "Dopo l'esame");
  assert.equal(puoSpostare(v, "2026-11-30", ctx), "Fuori dal piano");
  assert.equal(puoSpostare(v, "2026-11-24", ctx), true);
  const r = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-18", materia: "Fisica", testo: "File 2", a: "2026-11-17" }, ctx);
  assert.equal(r.errore, "Giorno passato");
});

test("una voce già fatta non si sposta; togliere una voce toglie anche la sua spunta", () => {
  const p = base();
  p.fatti.altro = ["manuale|Fisica|2026-11-16|File 1"];
  assert.match(applicaOperazione(p, { tipo: "sposta", da: "2026-11-16", materia: "Fisica", testo: "File 1", a: "2026-11-20" }, {}).errore, /già fatta/);
  const { plan } = applicaOperazione(p, { tipo: "togli", da: "2026-11-16", materia: "Fisica", testo: "File 1" });
  assert.deepEqual(plan.manuali["2026-11-16"], []);
  assert.deepEqual(plan.fatti.altro, []);
});

test("cambiare il testo tiene la spunta; testo vuoto no", () => {
  const p = base();
  p.fatti.altro = ["manuale|Fisica|2026-11-16|File 1"];
  const { plan } = applicaOperazione(p, { tipo: "testo", da: "2026-11-16", materia: "Fisica", testo: "File 1", nuovo: "  File 1 e 1bis " });
  assert.equal(plan.manuali["2026-11-16"][0].testo, "File 1 e 1bis");
  assert.deepEqual(plan.fatti.altro, ["manuale|Fisica|2026-11-16|File 1 e 1bis"]);
  assert.ok(applicaOperazione(p, { tipo: "testo", da: "2026-11-16", materia: "Fisica", testo: "File 1", nuovo: " " }).errore);
});

test("l'intervallo si legge dal testo (l'ultimo, se ce ne sono due) e si divide in due parti", () => {
  assert.deepEqual(intervalloDelTesto("File 08 (36–68)"), { s: 36, e: 68, prima: "File 08 (", dopo: ")" });
  assert.equal(intervalloDelTesto("Lezione pp. 242-256").e, 256);
  assert.equal(intervalloDelTesto("Sett. 9, 10 e 11"), null);
  assert.equal(intervalloDelTesto("File 3"), null);
  assert.deepEqual(partiDelTesto("File 08 (36–68)", 50), { fatta: "File 08 (36–50)", resto: "File 08 (51–68)" });
  assert.deepEqual(partiDelTesto("pp. 10–30", 29), { fatta: "pp. 10–29", resto: "pp. 30" });
  assert.equal(partiDelTesto("pp. 10–30", 30), null);   // l'ultima pagina vuol dire tutto fatto: basta la spunta
});

test("fatto a metà: la parte fatta resta spuntata dov'era, il resto resta da fare e scorre con le altre", () => {
  const { plan } = applicaOperazione(base(), { tipo: "meta", da: "2026-11-17", materia: "Analisi", testo: "Lezione pp. 10–30", fino: 20 });
  assert.deepEqual(plan.manuali["2026-11-17"].map((v) => v.testo), ["Lezione pp. 10–20", "Lezione pp. 21–30"]);
  assert.deepEqual(plan.fatti.altro, ["manuale|Analisi|2026-11-17|Lezione pp. 10–20"]);
  // il 17 è passato: la parte fatta resta lì; il resto scivola sul prossimo posto di Analisi (martedì 24, prima dell'esame)
  const p = calcola(plan, "2026-11-18");
  assert.equal(p.giorni["2026-11-17"].find((v) => v.testo === "Lezione pp. 10–20").stato, "fatto");
  assert.ok(testi(p, "2026-11-24").includes("Lezione pp. 21–30"));
});

test("le operazioni si rifanno in fila su un piano più nuovo; se una voce non c'è più, si ferma con un errore", () => {
  const ops = [
    { tipo: "sposta", da: "2026-11-18", materia: "Fisica", testo: "File 2", a: "2026-11-19" },
    { tipo: "testo", da: "2026-11-20", materia: "Fisica", testo: "File 3", nuovo: "File 3 e 4" },
  ];
  const nuovo = base();
  nuovo.fatti.altro = ["manuale|Analisi|2026-11-17|Lezione pp. 10–30"];   // spunta data intanto da un altro dispositivo
  const { plan } = applicaOperazioni(nuovo, ops, { oggi: "2026-11-16" });
  assert.deepEqual(plan.fatti.altro, ["manuale|Analisi|2026-11-17|Lezione pp. 10–30"]);
  assert.equal(plan.manuali["2026-11-20"][0].testo, "File 3 e 4");
  const senza = base();
  delete senza.manuali["2026-11-18"];
  assert.ok(applicaOperazioni(senza, ops, { oggi: "2026-11-16" }).errore);
  assert.match(descriviOperazione(ops[0]), /^Fisica File 2 → gio 19 nov/);
});

test("orari dello studio: si mettono e si tolgono per giorno e voce; restano solo quelli dell'ultima settimana", () => {
  const v = { tipo: "manuale", materia: "Fisica", testo: "File 2", manuale: true, origine: "2026-11-18" };
  const k = chiaveOrario(v, "2026-11-20");
  assert.equal(k, "manuale|Fisica|2026-11-18|File 2");             // la chiave segue il giorno scritto, non quello mostrato
  let p = conOrario({ orari: { "2026-11-01": { x: "09:00" } } }, "2026-11-20", k, "15:30");
  assert.equal(orarioDi(p, "2026-11-20", k), "15:30");
  assert.equal(p.orari["2026-11-01"], undefined);                    // vecchio: via
  assert.equal(orarioDi(conOrario(p, "2026-11-20", k, "25:00"), "2026-11-20", k), null);   // ora non valida = tolta
  p = conOrario(p, "2026-11-20", k, null);
  assert.deepEqual(p.orari, {});
});

test("spostare una voce saltata lascia una traccia sul giorno saltato, che segue la voce se la sposti ancora", () => {
  const ctx = { oggi: "2026-11-18" };
  const { plan: p1 } = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-16", materia: "Fisica", testo: "File 1", a: "2026-11-21" }, ctx);
  assert.deepEqual(p1.tracce, { "2026-11-16": [{ materia: "Fisica", testo: "File 1", a: "2026-11-21" }] });
  const { plan: p2 } = applicaOperazione(p1, { tipo: "sposta", da: "2026-11-21", materia: "Fisica", testo: "File 1", a: "2026-11-22" }, ctx);
  assert.deepEqual(p2.tracce, { "2026-11-16": [{ materia: "Fisica", testo: "File 1", a: "2026-11-22" }] });   // una sola traccia, aggiornata
  const { plan: p3 } = applicaOperazione(p2, { tipo: "testo", da: "2026-11-22", materia: "Fisica", testo: "File 1", nuovo: "File 1 bis" }, ctx);
  assert.equal(p3.tracce["2026-11-16"][0].testo, "File 1 bis");
  // spostare una voce di un giorno ancora da venire non lascia tracce
  const { plan: p4 } = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-20", materia: "Fisica", testo: "File 3", a: "2026-11-21" }, ctx);
  assert.deepEqual(p4.tracce, {});
});

test("rimettere in fila una voce fissata le toglie il segno: torna a scorrere con le altre", () => {
  const { plan: p1 } = applicaOperazione(base(), { tipo: "sposta", da: "2026-11-18", materia: "Fisica", testo: "File 2", a: "2026-11-21" }, { oggi: "2026-11-16" });
  const { plan: p2 } = applicaOperazione(p1, { tipo: "fila", da: "2026-11-21", materia: "Fisica", testo: "File 2" });
  assert.deepEqual(p2.manuali["2026-11-21"], [{ materia: "Fisica", testo: "File 2", fascia: "mattina" }]);
});

test("fatto a metà anche sugli elenchi: 'Sett. 9, 10 e 11' con la 9 e la 11 fatte", () => {
  assert.deepEqual(elencoDelTesto("Sett. 9, 10 e 11"), { prima: "Sett. ", numeri: [9, 10, 11] });
  assert.equal(elencoDelTesto("Sett. 3"), null);
  assert.deepEqual(partiDellElenco("Sett. 9, 10 e 11", [9, 11]), { fatta: "Sett. 9 e 11", resto: "Sett. 10" });
  assert.equal(partiDellElenco("Sett. 9 e 10", [9, 10]), null);   // tutte = basta la spunta
  const p = base();
  p.manuali["2026-11-22"] = [{ materia: "Fisica", testo: "Sett. 9, 10 e 11" }];
  const { plan } = applicaOperazione(p, { tipo: "meta", da: "2026-11-22", materia: "Fisica", testo: "Sett. 9, 10 e 11", numeri: [9] });
  assert.deepEqual(plan.manuali["2026-11-22"].map((v) => v.testo), ["Sett. 9", "Sett. 10 e 11"]);
  assert.ok(plan.fatti.altro.includes("manuale|Fisica|2026-11-22|Sett. 9"));
});

test("scambiare due giorni sposta le voci da fare (fissate), lascia quelle fatte e rispetta gli esami", () => {
  const p = base();
  p.fatti.altro = ["manuale|Fisica|2026-11-16|File 1", "manuale|Fisica|2026-11-18|File 2"];
  p.manuali["2026-11-18"] = [M("Fisica", "File 2", "mattina"), M("Analisi", "Ripasso", "pomeriggio")];
  const ctx = { oggi: "2026-11-17", esami: { Fisica: "2026-11-25" } };
  const { plan } = applicaOperazione(p, { tipo: "scambia", a: "2026-11-18", b: "2026-11-20" }, ctx);
  assert.deepEqual(plan.manuali["2026-11-18"].map((v) => v.testo), ["File 2", "File 3"]);    // la fatta resta, arriva File 3
  assert.deepEqual(plan.manuali["2026-11-20"].map((v) => v.testo), ["Ripasso"]);
  assert.ok(plan.manuali["2026-11-20"][0].fisso);
  assert.ok(applicaOperazione(p, { tipo: "scambia", a: "2026-11-16", b: "2026-11-20" }, ctx).errore);   // il 16 è passato
  assert.match(applicaOperazione(p, { tipo: "scambia", a: "2026-11-20", b: "2026-11-25" }, ctx).errore, /dopo l'esame/);
});

test("spostaGiorno sposta tutte le voci da fare di un giorno su un altro, lascia le fatte e tiene quelle già presenti nel giorno di arrivo", () => {
  const p = base();
  p.fatti.altro = ["manuale|Fisica|2026-11-16|File 1", "manuale|Fisica|2026-11-18|File 2"];
  p.manuali["2026-11-18"] = [M("Fisica", "File 2", "mattina"), M("Analisi", "Ripasso", "pomeriggio")];
  const ctx = { oggi: "2026-11-17", da: "2026-11-16", fine: "2026-11-26", esami: { Fisica: "2026-11-25", Analisi: "2026-11-26" }, liberi: ["2026-11-21"] };
  const { plan } = applicaOperazione(p, { tipo: "spostaGiorno", da: "2026-11-18", a: "2026-11-20" }, ctx);
  assert.deepEqual(plan.manuali["2026-11-18"].map((v) => v.testo), ["File 2"]);               // la fatta resta
  assert.deepEqual(plan.manuali["2026-11-20"].map((v) => v.testo), ["File 3", "Ripasso"]);    // quella già lì resta + arriva Ripasso
  assert.ok(applicaOperazione(p, { tipo: "spostaGiorno", da: "2026-11-18", a: "2026-11-21" }, ctx).errore); // giorno libero
  assert.ok(applicaOperazione(p, { tipo: "spostaGiorno", da: "2026-11-18", a: "2026-11-18" }, ctx).errore); // stesso giorno
  assert.match(descriviOperazione({ tipo: "spostaGiorno", da: "2026-11-18", a: "2026-11-20" }), /^Sposta giornata:/);
});

test("nota su una voce: si aggiunge, compare nel calendario e in studioDelGiorno, mantiene la spunta e si può togliere", () => {
  const p = base();
  p.fatti.altro = ["manuale|Fisica|2026-11-16|File 1"];
  const { plan: p1 } = applicaOperazione(p, { tipo: "nota", da: "2026-11-18", materia: "Fisica", testo: "File 2", nota: "  pag. 50 difficile  " });
  assert.equal(p1.manuali["2026-11-18"][0].nota, "pag. 50 difficile");
  const calc = calcola(p1, "2026-11-18");
  assert.equal(calc.giorni["2026-11-18"][0].nota, "pag. 50 difficile");
  assert.deepEqual(studioDelGiorno(calc, "2026-11-18"), ["Fisica: File 2 (pag. 50 difficile)"]);
  // anche su una voce già fatta la spunta resta intatta
  const { plan: pFatta } = applicaOperazione(p1, { tipo: "nota", da: "2026-11-16", materia: "Fisica", testo: "File 1", nota: "rivedere" });
  assert.deepEqual(pFatta.fatti.altro, ["manuale|Fisica|2026-11-16|File 1"]);
  // stringa vuota toglie la nota
  const { plan: p2 } = applicaOperazione(p1, { tipo: "nota", da: "2026-11-18", materia: "Fisica", testo: "File 2", nota: "   " });
  assert.equal(p2.manuali["2026-11-18"][0].nota, undefined);
  assert.match(descriviOperazione({ tipo: "nota", materia: "Fisica", testo: "File 2", nota: "pag. 50" }), /nota/);
});

test("la modifica di un giorno dalla chat tiene fissate le voci messe lì a mano che restano uguali", () => {
  const p = base();
  p.manuali["2026-11-21"] = [{ materia: "Fisica", testo: "File 2", fisso: true }, { materia: "Fisica", testo: "File 9" }];
  const out = applicaModificaGiorno(p, { giorno: "2026-11-21", voci: [{ materia: "Fisica", testo: "File 2" }, { materia: "Analisi", testo: "Nuova" }] });
  assert.deepEqual(out.manuali["2026-11-21"], [{ materia: "Fisica", testo: "File 2", fisso: true }, { materia: "Analisi", testo: "Nuova" }]);
});

test("le tracce più vecchie di 30 giorni (e quelle vuote) si tolgono al salvataggio", () => {
  const plan = { tracce: { "2026-10-01": [{ materia: "Fisica", testo: "File 1", a: "2026-10-03" }], "2026-11-20": [{ materia: "Fisica", testo: "File 9", a: "2026-11-26" }], "2026-11-21": [] } };
  assert.deepEqual(Object.keys(potaTracce(plan, "2026-11-25").tracce), ["2026-11-20"]);
  assert.equal(potaTracce({ manuali: {} }, "2026-11-25").tracce, undefined);
});
