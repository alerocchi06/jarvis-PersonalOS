import { test } from "node:test";
import assert from "node:assert/strict";
import { pianoStudio, rangeLabel, dateRange, studioDelGiorno, frasiPerTask, fattiDopoToggle, esamiPerMateria } from "../lib/pianoStudio.js";

const materie = [
  { nome: "Fisica", unita: 13, etichetta: "File", giorni: [0, 1, 2, 3, 4] },
  { nome: "Analisi", unita: 342, etichetta: "Lezione pp.", giorni: [0, 1, 2, 3, 4] },
  { nome: "Algebra", unita: 13, etichetta: "Sett.", giorni: [5, 6], nota: "Esercizi e Matlab" },
];

test("le etichette dei passi: uno, due di fila, un intervallo", () => {
  assert.equal(rangeLabel("File", 5, 5), "File 5");
  assert.equal(rangeLabel("Sett.", 1, 2), "Sett. 1 e 2");
  assert.equal(rangeLabel("Lezione pp.", 113, 124), "Lezione pp. 113–124");
  assert.equal(rangeLabel("File", 3, 6), "File 3–6");
});

test("ogni unità di ogni materia finisce in un giorno, una sola volta, in ordine", () => {
  const p = pianoStudio({ da: "2026-11-02", a: "2026-12-24", materie });
  for (const m of materie) {
    const voci = Object.keys(p.giorni).sort().flatMap((k) => p.giorni[k]).filter((v) => v.tipo === "studio" && v.materia === m.nome);
    let prossima = 1;
    for (const v of voci) { assert.equal(v.da, prossima, `${m.nome}: salto o ripetizione`); assert.ok(v.a >= v.da); prossima = v.a + 1; }
    assert.equal(prossima - 1, m.unita, `${m.nome}: unità non tutte coperte`);
  }
});

test("rispetta i giorni scelti: Algebra solo nel weekend, Fisica e Analisi solo nei feriali", () => {
  const p = pianoStudio({ da: "2026-11-02", a: "2026-12-24", materie });
  const wd = (k) => (new Date(`${k}T12:00:00Z`).getUTCDay() + 6) % 7;
  for (const [k, voci] of Object.entries(p.giorni)) for (const v of voci) {
    if (v.tipo !== "studio") continue;
    if (v.materia === "Algebra") assert.ok(wd(k) >= 5, `${k} Algebra in un feriale`);
    else assert.ok(wd(k) <= 4, `${k} ${v.materia} nel weekend`);
  }
});

test("lo studio finisce prima, e negli ultimi giorni ci sono ripassi, simulazioni e temi completi", () => {
  const p = pianoStudio({ da: "2026-11-02", a: "2026-12-24", materie, giorniRipasso: 12 });
  assert.equal(p.fineStudio, "2026-12-12");
  const dopo = Object.keys(p.giorni).filter((k) => k > p.fineStudio).flatMap((k) => p.giorni[k]);
  const tipi = new Set(dopo.map((v) => v.tipo));
  assert.ok(tipi.has("ripasso") && tipi.has("simulazione") && tipi.has("tema"), [...tipi].join());
  assert.equal(Object.keys(p.giorni).filter((k) => k <= p.fineStudio).flatMap((k) => p.giorni[k]).some((v) => v.tipo === "tema"), false);
});

test("le lezioni fisse dell'orario compaiono nei giorni giusti", () => {
  const p = pianoStudio({ da: "2026-11-02", a: "2026-11-08", materie: [], lezioni: [{ day: 0, subject: "Fisica", start: "14:30", end: "16:00" }] });
  assert.deepEqual(p.giorni["2026-11-02"].map((v) => v.testo), ["Lezione 14:30–16:00"]);
  assert.equal(p.giorni["2026-11-03"].length, 0);
});

test("input vuoto o sbagliato non rompe niente", () => {
  assert.deepEqual(pianoStudio({}).giorni, {});
  assert.deepEqual(pianoStudio({ da: "2026-12-01", a: "2026-11-01" }).giorni, {});
  const p = pianoStudio({ da: "2026-11-02", a: "2026-11-03", materie: [{ nome: "X", unita: 0, giorni: [0] }, { nome: "Y", unita: 5, giorni: [] }] });
  assert.ok(Object.keys(p.giorni).length === 2);
  assert.equal(dateRange("2026-11-02", "2026-11-04").length, 3);
});

test("la riga del giorno e le frasi per i task", () => {
  const p = pianoStudio({ da: "2026-11-02", a: "2026-11-30", materie });
  assert.match(studioDelGiorno(p, "2026-11-02").join(" · "), /Analisi: Lezione pp\. 1–\d+/);
  assert.ok(["2026-11-03", "2026-11-04", "2026-11-05"].some((k) => /Fisica: File \d/.test(studioDelGiorno(p, k).join(" · "))));
  const frasi = frasiPerTask(p, "2026-11-02", "2026-11-03");
  assert.ok(frasi.length >= 2 && frasi.every((f) => /entro 2026-11-0[23]$/.test(f.frase)));
  assert.ok(frasi[0].frase.startsWith("Studiare "));
});

import { addRange, removeRange, covered, normRanges, chiaveAltro } from "../lib/pianoStudio.js";

test("le unità fatte si uniscono, si tolgono e si controllano come intervalli", () => {
  assert.deepEqual(addRange([[1, 2]], 3, 4), [[1, 4]]);
  assert.deepEqual(addRange([[1, 2]], 5, 6), [[1, 2], [5, 6]]);
  assert.deepEqual(removeRange([[1, 10]], 4, 5), [[1, 3], [6, 10]]);
  assert.deepEqual(removeRange([[1, 3]], 1, 3), []);
  assert.equal(covered([[1, 10]], 3, 7), true);
  assert.equal(covered([[1, 4], [6, 10]], 3, 7), false);
  assert.deepEqual(normRanges([[5, 6], [1, 2], [3, 4]]), [[1, 6]]);
});

test("senza 'oggi' i passi sono tutti da fare; con quello che hai fatto risultano fatti", () => {
  const m = [{ nome: "Fisica", unita: 10, etichetta: "File", giorni: [0, 1, 2, 3, 4] }];
  const p = pianoStudio({ da: "2026-11-02", a: "2026-11-13", materie: m, giorniRipasso: 0, fatti: { unita: { Fisica: [[1, 3]] }, altro: [] } });
  const voci = Object.values(p.giorni).flat().filter((v) => v.tipo === "studio");
  assert.ok(voci.every((v) => v.stato === (v.a <= 3 ? "fatto" : "da fare")));
});

test("se sei indietro, i giorni passati restano e quello che manca si ridistribuisce da oggi", () => {
  const m = [{ nome: "Analisi", unita: 100, etichetta: "Lezione pp.", giorni: [0, 1, 2, 3, 4] }];
  const base = { da: "2026-11-02", a: "2026-11-27", materie: m, giorniRipasso: 0 };
  const originale = pianoStudio(base);
  // a metà piano (16 novembre) non hai fatto niente
  const p = pianoStudio({ ...base, oggi: "2026-11-16", fatti: { unita: {}, altro: [] } });
  assert.ok(p.indietro.length === 1 && p.indietro[0].unita > 30 && p.indietro[0].ridistribuite);
  assert.ok(Object.entries(p.giorni).filter(([k]) => k < "2026-11-16").flatMap(([, v]) => v).filter((v) => v.tipo === "studio").every((v) => v.stato === "saltato"));
  // le unità rimaste sono TUTTE e solo nei giorni da oggi in poi, ognuna una volta
  const futuro = Object.entries(p.giorni).filter(([k]) => k >= "2026-11-16").flatMap(([, v]) => v).filter((v) => v.tipo === "studio");
  const unita = futuro.flatMap((v) => Array.from({ length: v.a - v.da + 1 }, (_, i) => v.da + i)).sort((x, y) => x - y);
  assert.deepEqual(unita, Array.from({ length: 100 }, (_, i) => i + 1));
  // e ora ogni giorno futuro ha più da fare di prima
  const prima = Object.entries(originale.giorni).find(([k]) => k === "2026-11-16")[1][0];
  const dopo = p.giorni["2026-11-16"][0];
  assert.ok(dopo.a - dopo.da > prima.a - prima.da);
});

test("in pari col piano non c'è nessun ritardo; le chiavi dei temi sono stabili", () => {
  const m = [{ nome: "Fisica", unita: 10, etichetta: "File", giorni: [0, 1, 2, 3, 4] }];
  const p = pianoStudio({ da: "2026-11-02", a: "2026-11-13", materie: m, giorniRipasso: 0, oggi: "2026-11-09", fatti: { unita: { Fisica: [[1, 5]] }, altro: [] } });
  assert.deepEqual(p.indietro, []);
  assert.equal(chiaveAltro({ tipo: "tema", materia: "Analisi" }, "2026-12-20"), "tema|Analisi|2026-12-20");
});

test("un calendario scritto a mano mostra esattamente quelle voci, e si segnano fatte una per una", () => {
  const manuali = {
    "2026-11-14": [{ materia: "Fisica", testo: "File 04" }, { materia: "Fisica", testo: "File 05" }, { materia: "Analisi", testo: "Esercizi (Derivate, Taylor, Integrali)" }],
    "2026-11-16": [{ materia: "Analisi", testo: "Lezione pp. 184–196" }],
  };
  const lezioni = [{ day: 0, subject: "Fisica", start: "14:30", end: "16:00" }];
  const p = pianoStudio({ da: "2026-11-13", a: "2026-11-17", materie, manuali, lezioni, oggi: "2026-11-13", fatti: { unita: {}, altro: ["manuale|Fisica|2026-11-14|File 04"] } });
  const sabato = p.giorni["2026-11-14"];
  assert.deepEqual(sabato.map((v) => v.testo), ["File 04", "File 05", "Esercizi (Derivate, Taylor, Integrali)"]);
  assert.deepEqual(sabato.map((v) => v.stato), ["fatto", "da fare", "da fare"]); // due Fisica nello stesso giorno restano distinte
  assert.deepEqual(p.giorni["2026-11-13"], []); // niente di inventato nei giorni vuoti
  assert.equal(p.giorni["2026-11-16"].filter((v) => v.tipo === "lezione").length, 1); // le lezioni dell'orario restano
  assert.ok(p.giorni["2026-11-16"].some((v) => v.testo === "Lezione pp. 184–196"));
  assert.equal(p.fineStudio, "2026-11-16");
  assert.deepEqual(studioDelGiorno(p, "2026-11-14"), ["Fisica: File 05", "Analisi: Esercizi (Derivate, Taylor, Integrali)"]);
  assert.equal(chiaveAltro({ tipo: "manuale", materia: "Fisica", testo: "File 04", manuale: true }, "2026-11-14"), "manuale|Fisica|2026-11-14|File 04");
});

test("senza voci scritte a mano il calcolo automatico non cambia", () => {
  const a = pianoStudio({ da: "2026-11-02", a: "2026-11-13", materie, giorniRipasso: 3 });
  const b = pianoStudio({ da: "2026-11-02", a: "2026-11-13", materie, giorniRipasso: 3, manuali: {} });
  assert.deepEqual(a.giorni, b.giorni);
});

test("nel calendario a mano ogni voce porta la sua fascia (mattina sopra la barra, pomeriggio sotto)", () => {
  const manuali = { "2026-11-16": [{ materia: "Fisica", testo: "File 06", fascia: "mattina" }, { materia: "Analisi1", testo: "Lezione pp. 184–196", fascia: "pomeriggio" }, { materia: "Algebra", testo: "Sett. 1" }] };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-17", materie, manuali });
  assert.deepEqual(p.giorni["2026-11-16"].map((v) => v.fascia), ["mattina", "pomeriggio", null]);
});

test("il tocco su una voce la segna fatta e un secondo tocco la toglie (stessa regola ovunque)", () => {
  const voce = { tipo: "manuale", materia: "Fisica", testo: "File 06", manuale: true, stato: "da fare" };
  const una = fattiDopoToggle(null, "2026-11-16", voce);
  assert.deepEqual(una.altro, ["manuale|Fisica|2026-11-16|File 06"]);
  const due = fattiDopoToggle(una, "2026-11-16", { ...voce, stato: "fatto" });
  assert.deepEqual(due.altro, []);
  const studio = fattiDopoToggle({ unita: {}, altro: [] }, "2026-11-16", { tipo: "studio", materia: "Fisica", da: 3, a: 4, stato: "da fare" });
  assert.deepEqual(studio.unita.Fisica, [[3, 4]]);
});

// ---- il calendario a mano si riassesta da solo (cascata, giorni liberi, taglio dei ripassi)
const M = (materia, testo, fascia = "mattina") => ({ materia, testo, fascia });
const base = {
  "2026-11-16": [M("Fisica", "File 1")],
  "2026-11-17": [M("Fisica", "File 2")],
  // il 18 è libero
  "2026-11-19": [M("Fisica", "File 3")],
  "2026-11-20": [M("Fisica", "Ripasso")],
};
const testi = (p, k) => p.giorni[k].filter((v) => v.tipo !== "lezione").map((v) => v.testo);

test("una voce saltata scivola a cascata sul giorno dopo, saltando i giorni liberi", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-21", materie, manuali: base, oggi: "2026-11-17" });
  assert.deepEqual(testi(p, "2026-11-16"), ["File 1"]);                      // il passato resta com'era
  assert.equal(p.giorni["2026-11-16"][0].stato, "saltato");
  assert.deepEqual(testi(p, "2026-11-17"), ["File 1"]);                      // la saltata prende il posto di oggi...
  assert.deepEqual(testi(p, "2026-11-18"), []);                              // ...il giorno libero resta libero...
  assert.deepEqual(testi(p, "2026-11-19"), ["File 2"]);                      // ...e il resto scorre di un posto
  assert.deepEqual(testi(p, "2026-11-20"), ["File 3"]);
  assert.deepEqual(p.tagliati.map((v) => v.testo), ["Ripasso"]);            // in fondo non c'era più posto: salta il ripasso
  assert.deepEqual(p.nonCiStanno, []);
  assert.deepEqual(p.indietro, [{ materia: "Fisica", unita: 1, ridistribuite: true }]);
});

test("in pari col calendario non si sposta niente", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-21", materie, manuali: base, oggi: "2026-11-17", fatti: { unita: {}, altro: ["manuale|Fisica|2026-11-16|File 1"] } });
  assert.deepEqual(testi(p, "2026-11-17"), ["File 2"]);
  assert.deepEqual(testi(p, "2026-11-19"), ["File 3"]);
  assert.deepEqual(p.indietro, []);
  assert.deepEqual(p.tagliati, []);
});

test("una voce spostata si segna fatta sul giorno in cui era scritta, e il calendario torna com'era", () => {
  const spostata = pianoStudio({ da: "2026-11-16", a: "2026-11-21", materie, manuali: base, oggi: "2026-11-17" }).giorni["2026-11-17"][0];
  assert.equal(spostata.origine, "2026-11-16");
  const fatti = fattiDopoToggle(null, "2026-11-17", spostata);
  assert.deepEqual(fatti.altro, ["manuale|Fisica|2026-11-16|File 1"]);
  const dopo = pianoStudio({ da: "2026-11-16", a: "2026-11-21", materie, manuali: base, oggi: "2026-11-17", fatti });
  assert.deepEqual(testi(dopo, "2026-11-17"), ["File 2"]);
  assert.equal(dopo.giorni["2026-11-16"][0].stato, "fatto");
});

test("se non c'è posto nemmeno dopo i ripassi, quello che non ci sta resta segnalato", () => {
  const stretto = { "2026-11-16": [M("Fisica", "File 1")], "2026-11-17": [M("Fisica", "File 2")], "2026-11-18": [M("Fisica", "File 3")] };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-18", materie, manuali: stretto, oggi: "2026-11-17" });
  assert.deepEqual(p.nonCiStanno.map((v) => v.testo), ["File 3"]);
  assert.deepEqual(p.tagliati, []);
});

// ---- ogni materia scorre SOLO sui suoi posti (Algebra solo la domenica), mai su quelli di un'altra
const wdi = (k) => (new Date(`${k}T12:00:00Z`).getUTCDay() + 6) % 7;
const settimane = {
  "2026-11-16": [M("Fisica", "File 1"), M("Analisi1", "Lezione 1", "pomeriggio")],   // lunedì
  "2026-11-17": [M("Analisi1", "Lezione 2", "pomeriggio")],
  "2026-11-18": [M("Fisica", "File 2")],
  "2026-11-22": [M("Algebra", "Sett. 1")],                                              // domenica
  "2026-11-23": [M("Fisica", "File 3"), M("Analisi1", "Lezione 3", "pomeriggio")],
  "2026-11-29": [M("Algebra", "Sett. 2"), M("Fisica", "Ripasso")],                      // domenica
  "2026-11-30": [M("Analisi1", "Lezione 4", "pomeriggio")],
};

test("una voce saltata resta nei giorni della sua materia: Algebra mai fuori dalla domenica", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-30", materie, manuali: settimane, oggi: "2026-11-24", fatti: { unita: {}, altro: [
    "manuale|Fisica|2026-11-16|File 1", "manuale|Analisi1|2026-11-16|Lezione 1", "manuale|Analisi1|2026-11-17|Lezione 2", "manuale|Fisica|2026-11-18|File 2",
    "manuale|Fisica|2026-11-23|File 3", "manuale|Analisi1|2026-11-23|Lezione 3",
  ] } });   // saltata: Algebra "Sett. 1" della domenica 22
  const giorniDi = (materia) => Object.entries(p.giorni).filter(([, vs]) => vs.some((v) => v.materia === materia && v.stato !== "saltato")).map(([k]) => wdi(k));
  assert.deepEqual([...new Set(giorniDi("Algebra"))], [6]);                       // solo domeniche
  const sett1 = p.giorni["2026-11-29"].find((v) => v.testo === "Sett. 1");
  assert.ok(sett1 && sett1.spostata);                                              // la saltata va alla domenica dopo
  assert.deepEqual(testi(p, "2026-11-23").sort(), ["File 3", "Lezione 3"]);        // Fisica e Analisi1 non si toccano
  assert.deepEqual(p.nonCiStanno.map((v) => v.testo), ["Sett. 2"]);                // l'ultima domenica non basta: resta segnalata
});

test("quando si toglie un ripasso per fare posto, le voci dopo di lui non si spostano prima del loro giorno", () => {
  const m = {
    "2026-11-16": [M("Analisi1", "Lezione 1", "pomeriggio")],
    "2026-11-17": [M("Analisi1", "Lezione 2", "pomeriggio")],
    "2026-11-18": [M("Analisi1", "Simulazione 1", "pomeriggio")],
    "2026-11-19": [M("Analisi1", "Tema d'esame 1", "pomeriggio")],
  };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-19", materie, manuali: m, oggi: "2026-11-17", fatti: { unita: {}, altro: [] } });   // saltata: Lezione 1
  assert.deepEqual(p.tagliati.map((v) => v.testo), ["Simulazione 1"]);
  assert.deepEqual(testi(p, "2026-11-17"), ["Lezione 1"]);                         // la saltata prende il posto di oggi
  assert.deepEqual(testi(p, "2026-11-18"), ["Lezione 2"]);                         // Lezione 2 prende il posto della simulazione tolta
  assert.deepEqual(testi(p, "2026-11-19"), ["Tema d'esame 1"]);                    // il tema resta dov'era
  assert.deepEqual(p.nonCiStanno, []);
});

test("ogni cosa non fatta prende il posto successivo della materia: lezioni e simulazioni scalano di uno, nessun salto", () => {
  const m = {
    "2026-11-16": [M("Analisi", "Lezione 1", "pomeriggio")],
    "2026-11-17": [M("Analisi", "Lezione 2", "pomeriggio")],
    "2026-11-18": [M("Analisi", "Simulazione 1", "pomeriggio")],
    "2026-11-19": [M("Analisi", "Tema d'esame 1", "pomeriggio")],
  };
  // oggi 17: Lezione 1 non è segnata come fatta. L'esame è il 25: c'è un giorno di Analisi in più dopo l'ultimo scritto (il 19)
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-19", materie, manuali: m, oggi: "2026-11-17", fatti: { unita: {}, altro: [] }, esami: { Analisi: "2026-11-25" } });
  assert.deepEqual(testi(p, "2026-11-17"), ["Lezione 1"]);                  // la non fatta va al posto successivo...
  assert.deepEqual(testi(p, "2026-11-18"), ["Lezione 2"]);                  // ...e ciascuna scala di uno...
  assert.deepEqual(testi(p, "2026-11-19"), ["Simulazione 1"]);
  assert.deepEqual(testi(p, "2026-11-20"), ["Tema d'esame 1"]);             // ...l'ultima va nel giorno in più: nessuna simulazione si sposta di settimane
  assert.deepEqual(p.tagliati, []);
});

test("una lezione non fatta non va mai nel giorno degli esercizi: gli esercizi hanno la loro fila", () => {
  const m = {
    "2026-11-16": [M("Analisi", "Lezione 1", "pomeriggio")],
    "2026-11-17": [M("Analisi", "Esercizi (Derivate)", "pomeriggio")],
    "2026-11-18": [M("Analisi", "Lezione 2", "pomeriggio")],
  };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-18", materie, manuali: m, oggi: "2026-11-17", fatti: { unita: {}, altro: [] }, esami: { Analisi: "2026-11-25" } });
  assert.deepEqual(testi(p, "2026-11-17"), ["Esercizi (Derivate)"]);        // il giorno degli esercizi resta degli esercizi
  assert.deepEqual(testi(p, "2026-11-18"), ["Lezione 1"]);                  // la lezione non fatta prende la lezione successiva
  assert.deepEqual(testi(p, "2026-11-19"), ["Lezione 2"]);
});

// ---- giorni liberi, piano fino all'esame, posti in più prima di togliere un ripasso
const matV = [
  { nome: "Fisica", giorni: [0, 2, 4] },          // lunedì, mercoledì, venerdì
  { nome: "Algebra", giorni: [6] },               // solo domenica
];
const cal = {
  "2026-11-16": [M("Fisica", "File 1")],           // lunedì
  "2026-11-18": [M("Fisica", "File 2")],           // mercoledì
  "2026-11-20": [M("Fisica", "Ripasso")],          // venerdì
  "2026-11-22": [M("Algebra", "Sett. 1")],         // domenica
};

test("l'esame allunga il calendario fino al suo giorno, e il giorno dell'esame ha il suo segnalino", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: cal, oggi: "2026-11-16", esami: { Fisica: "2026-12-04", Algebra: "2026-12-14" } });
  assert.equal(p.fine, "2026-12-14");
  assert.ok(p.giorni["2026-12-14"]);
  assert.deepEqual(p.esami, { "2026-12-04": ["Fisica"], "2026-12-14": ["Algebra"] });
  assert.equal(pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: cal, oggi: "2026-11-16" }).fine, "2026-11-22");   // senza esami: com'era
});

test("l'esame si ricava dagli esami dell'università ('Fisica1' è 'Fisica'), il prossimo da oggi; il giorno scritto sulla materia vince", () => {
  const exams = [{ subject: "Fisica1", date: "2027-01-11" }, { subject: "Analisi1", date: "2027-01-18" }, { subject: "Analisi1", date: "2027-02-03" }, { subject: "Algebra", date: "2027-02-15" }];
  const mat = [{ nome: "Fisica" }, { nome: "Analisi1" }, { nome: "Algebra", esame: "2027-03-01" }, { nome: "Chimica" }];
  assert.deepEqual(esamiPerMateria(mat, exams, "2026-11-15"), { Fisica: "2027-01-11", Analisi1: "2027-01-18", Algebra: "2027-03-01" });
  assert.equal(esamiPerMateria(mat, exams, "2027-01-20").Analisi1, "2027-02-03");
});

test("un giorno libero resta vuoto e le sue voci passano al prossimo posto della stessa materia", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: cal, oggi: "2026-11-16", liberi: ["2026-11-18"], esami: { Fisica: "2026-12-04", Algebra: "2026-12-14" } });
  assert.deepEqual(testi(p, "2026-11-18"), []);
  assert.deepEqual(p.liberi, ["2026-11-18"]);
  assert.deepEqual(testi(p, "2026-11-16"), ["File 1"]);
  assert.deepEqual(testi(p, "2026-11-20"), ["File 2"]);       // File 2 prende il posto successivo di Fisica (quello del Ripasso)
  assert.deepEqual(testi(p, "2026-11-23"), ["Ripasso"]);      // e il Ripasso scivola sul primo posto in più: lunedì 23
  assert.deepEqual(p.tagliati, []);
  assert.deepEqual(p.indietro, []);                            // un giorno libero scelto non è un ritardo
});

test("se il calendario non ha più posto si usano i giorni della materia fino all'esame, prima di togliere un ripasso", () => {
  const fatti = { unita: {}, altro: [] };
  const senza = pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: cal, oggi: "2026-11-18", fatti });
  assert.deepEqual(senza.tagliati.map((v) => v.testo), ["Ripasso"]);          // oggi 18: File 1 saltato, senza posti in più sparisce il Ripasso
  const con = pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: cal, oggi: "2026-11-18", fatti, esami: { Fisica: "2026-12-04", Algebra: "2026-12-14" } });
  assert.deepEqual(con.tagliati, []);
  assert.deepEqual(testi(con, "2026-11-20"), ["File 2"]);                       // File 2 prende il posto successivo di Fisica
  assert.deepEqual(testi(con, "2026-11-23"), ["Ripasso"]);                      // il ripasso non è tolto: scivola sul lunedì in più
  assert.equal(wdi("2026-11-23"), 0);
});

test("i posti in più rispettano i giorni della materia e il giorno prima dell'esame", () => {
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-22", materie: matV, manuali: { ...cal, "2026-11-29": [M("Algebra", "Sett. 2")] }, oggi: "2026-11-30", fatti: { unita: {}, altro: [] }, esami: { Fisica: "2026-12-04", Algebra: "2026-12-07" } });
  const alg = Object.entries(p.giorni).flatMap(([k, vs]) => vs.filter((v) => v.materia === "Algebra" && v.spostata).map(() => k));
  assert.ok(alg.every((k) => wdi(k) === 6 && k < "2026-12-07"));              // solo domeniche, e prima dell'esame
});

test("una voce spostata non finisce mai sul giorno dell'esame o dopo, nemmeno se il calendario scritto va oltre", () => {
  // l'esame di Fisica è stato anticipato al 20: il calendario scritto ha ancora un giorno di Fisica dopo (il 23)
  const m = { ...cal, "2026-11-23": [M("Fisica", "File 3")] };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-23", materie: matV, manuali: m, oggi: "2026-11-18", fatti: { unita: {}, altro: [] }, esami: { Fisica: "2026-11-20", Algebra: "2026-12-14" } });
  const fis = Object.entries(p.giorni).flatMap(([k, vs]) => vs.filter((v) => v.materia === "Fisica" && v.spostata).map(() => k));
  assert.ok(fis.every((k) => k < "2026-11-20"));                              // niente spostato sul giorno dell'esame o dopo
  assert.ok(p.nonCiStanno.length > 0);                                          // quello che non ci sta è segnalato, non spinto oltre
});

test("le prove (ripassi, temi) restano dopo le lezioni che le precedevano, anche se le lezioni scivolano avanti", () => {
  const m = {
    "2026-11-16": [M("Fisica", "File 1")],
    "2026-11-18": [M("Fisica", "File 2")],
    "2026-11-20": [M("Fisica", "File 3")],
    "2026-11-23": [M("Fisica", "Ripasso")],
    "2026-11-25": [M("Fisica", "Tema d'esame completo")],
  };
  // oggi 18: File 1 è saltato, quindi File 2, File 3 e il resto scorrono di un posto
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-25", materie: matV, manuali: m, oggi: "2026-11-18", fatti: { unita: {}, altro: [] }, esami: { Fisica: "2026-12-20" } });
  const dove = (t) => Object.entries(p.giorni).find(([, vs]) => vs.some((v) => v.testo === t && v.stato !== "saltato"))[0];
  assert.ok(dove("Ripasso") > dove("File 3"));
  assert.ok(dove("Tema d'esame completo") > dove("Ripasso"));
  assert.deepEqual(p.nonCiStanno, []);
  assert.deepEqual(p.tagliati, []);
  // se non è scivolato niente, le prove restano dov'erano
  const pari = pianoStudio({ da: "2026-11-16", a: "2026-11-25", materie: matV, manuali: m, oggi: "2026-11-18", fatti: { unita: {}, altro: ["manuale|Fisica|2026-11-16|File 1"] }, esami: { Fisica: "2026-12-20" } });
  assert.deepEqual(testi(pari, "2026-11-23"), ["Ripasso"]);
  assert.deepEqual(testi(pari, "2026-11-25"), ["Tema d'esame completo"]);
});

const calPrestito = {
  "2026-11-16": [M("Fisica", "File 1")],
  "2026-11-17": [M("Analisi", "Lezione 1")],
  "2026-11-18": [M("Fisica", "File 2")],
  "2026-11-19": [M("Analisi", "Lezione 2")],
  "2026-11-20": [M("Fisica", "File 3")],
};
const argsPrestito = (esami) => ({ da: "2026-11-16", a: "2026-11-20", materie, manuali: calPrestito, oggi: "2026-11-17", esami });
const dove = (p, materia) => Object.entries(p.giorni).flatMap(([k, vv]) => vv.filter((v) => v.materia === materia && v.tipo !== "lezione").map((v) => [k, v.testo]));

test("se i giorni non bastano per l'esame più vicino, un'altra materia presta il giorno che serve (uno solo) e riprende dopo", () => {
  const p = pianoStudio(argsPrestito({ Fisica: "2026-11-21", Analisi: "2026-12-10" }));
  assert.deepEqual(testi(p, "2026-11-17"), ["File 1"]);       // il posto di Analisi di oggi va a Fisica
  assert.deepEqual(testi(p, "2026-11-18"), ["File 2"]);
  assert.deepEqual(testi(p, "2026-11-20"), ["File 3"]);
  assert.deepEqual(p.nonCiStanno, []);
  assert.deepEqual(p.tagliati, []);
  assert.deepEqual(p.concentrati, [{ materia: "Fisica", fino: "2026-11-21", prestiti: [{ materia: "Analisi", giorni: 1 }] }]);
  // Analisi non è sospesa: ha perso un solo posto, le due lezioni ci sono ancora, la seconda scivola dopo l'esame di Fisica
  assert.deepEqual(dove(p, "Analisi").map(([, t]) => t), ["Lezione 1", "Lezione 2"]);
  assert.equal(dove(p, "Analisi")[0][0], "2026-11-19");
});

test("se la materia che dovrebbe prestare poi non ci starebbe, non presta: niente guai alle altre materie", () => {
  const p = pianoStudio(argsPrestito({ Fisica: "2026-11-21", Analisi: "2026-11-22" }));   // Analisi non ha giorni in più prima del suo esame
  assert.equal(p.concentrati, undefined);
  assert.deepEqual(testi(p, "2026-11-17"), ["File 1"].slice(1).concat(["Lezione 1"]));
  assert.deepEqual(p.nonCiStanno.map((v) => v.materia), ["Fisica"]);
});

test("senza esami più lontani (o se i giorni bastano) niente viene prestato", () => {
  const cal = { "2026-11-16": [M("Fisica", "File 1")], "2026-11-17": [M("Analisi", "Lezione 1")], "2026-11-18": [M("Fisica", "File 2")] };
  const p = pianoStudio({ da: "2026-11-16", a: "2026-11-18", materie, manuali: cal, oggi: "2026-11-17", esami: { Fisica: "2026-11-21", Analisi: "2026-12-10" } });
  assert.equal(p.concentrati, undefined);
  assert.deepEqual(testi(p, "2026-11-17"), ["Lezione 1"]);
});

const conImp = (imp) => materie.map((m) => ({ ...m, importanza: imp[m.nome] }));

test("l'importanza di ogni materia: presta solo a una importante almeno quanto lei", () => {
  const esami = { Fisica: "2026-11-21", Analisi: "2026-12-10" };
  // Analisi conta più di Fisica: non può prestarle giorni, anche se ha l'esame dopo
  const p = pianoStudio({ ...argsPrestito(esami), materie: conImp({ Fisica: 2, Analisi: 5 }) });
  assert.equal(p.concentrati, undefined);
  assert.deepEqual(p.nonCiStanno.map((v) => v.materia), ["Fisica"]);
  // al contrario (Fisica conta di più) il prestito c'è; e a pari importanza vale l'esame più lontano
  assert.deepEqual(pianoStudio({ ...argsPrestito(esami), materie: conImp({ Fisica: 5, Analisi: 2 }) }).concentrati?.[0].prestiti, [{ materia: "Analisi", giorni: 1 }]);
  assert.deepEqual(pianoStudio({ ...argsPrestito(esami), materie: conImp({ Fisica: 3, Analisi: 3 }) }).concentrati?.[0].prestiti, [{ materia: "Analisi", giorni: 1 }]);
});

test("chi conta meno presta per primo", () => {
  const cal = { ...calPrestito, "2026-11-19": [M("Analisi", "Lezione 2"), M("Algebra", "Sett. 1", "pomeriggio")] };
  const esami = { Fisica: "2026-11-21", Analisi: "2026-12-10", Algebra: "2026-12-20" };
  const base = { ...argsPrestito(esami), manuali: cal };
  assert.equal(pianoStudio({ ...base, materie: conImp({ Fisica: 5, Analisi: 3, Algebra: 1 }) }).concentrati?.[0].prestiti[0].materia, "Algebra");
  assert.equal(pianoStudio({ ...base, materie: conImp({ Fisica: 5, Analisi: 1, Algebra: 3 }) }).concentrati?.[0].prestiti[0].materia, "Analisi");
});

// ---- un solo modo di calcolare il piano dai dati dell'università
test("tutte le schermate calcolano il piano con pianoDaUniversita (niente copie degli argomenti che restano indietro)", async () => {
  const fs = await import("node:fs");
  const { execSync } = await import("node:child_process");
  const file = execSync("git ls-files app components lib", { encoding: "utf8" }).split("\n").filter((f) => /\.js$/.test(f) && f !== "lib/pianoStudio.js");
  const copie = file.filter((f) => /[^.\w]pianoStudio\(\{/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(copie, [], `calcolano il piano a mano: ${copie.join(", ")}`);
});

test("pianoDaUniversita dà lo stesso piano del calcolo completo, con esami e giorni liberi", async () => {
  const { pianoDaUniversita } = await import("../lib/pianoStudio.js");
  const plan = { da: "2026-11-16", a: "2026-11-22", materie: [{ nome: "Fisica", giorni: [0, 2, 4] }], manuali: { "2026-11-16": [M("Fisica", "File 1")], "2026-11-18": [M("Fisica", "File 2")] }, liberi: ["2026-11-18"], fatti: { unita: {}, altro: [] } };
  const exams = [{ subject: "Fisica1", date: "2026-11-27" }];
  const a = pianoDaUniversita(plan, exams, "2026-11-16");
  const b = pianoStudio({ ...plan, oggi: "2026-11-16", esami: { Fisica: "2026-11-27" } });
  assert.deepEqual(a, b);
  assert.equal(a.fine, "2026-11-27");                    // arriva fino all'esame
  assert.equal(pianoDaUniversita(null, exams, "2026-11-16"), null);
});

// ---- voci fissate a mano (trascinate) insieme ai prestiti fra materie
test("una voce fissata non viene mai prestata: il prestito usa il giorno dopo della materia che presta", () => {
  const conFissa = { ...calPrestito, "2026-11-17": [{ ...M("Analisi", "Lezione 1"), fisso: true }] };
  const p = pianoStudio({ ...argsPrestito({ Fisica: "2026-11-21", Analisi: "2026-12-10" }), manuali: conFissa });
  assert.deepEqual(testi(p, "2026-11-17"), ["Lezione 1"]);                   // resta dov'è stata messa
  assert.deepEqual(p.concentrati?.[0].prestiti, [{ materia: "Analisi", giorni: 1 }]);
  assert.ok(dove(p, "Fisica").filter(([k]) => k >= "2026-11-17").every(([k]) => k < "2026-11-21"));   // Fisica tutta prima dell'esame
  assert.deepEqual(p.nonCiStanno, []);
  const testiFuturi = Object.entries(p.giorni).filter(([k]) => k >= "2026-11-17").flatMap(([, vs]) => vs.filter((v) => v.tipo !== "lezione").map((v) => v.testo));
  assert.equal(new Set(testiFuturi).size, testiFuturi.length);               // nessuna voce doppia
});

test("una voce fissata nel giorno di un'altra materia ci resta, e le altre trovano posto senza prestiti", () => {
  const conFissa = { ...calPrestito, "2026-11-20": [], "2026-11-19": [M("Analisi", "Lezione 2"), { ...M("Fisica", "File 3"), fisso: true }] };
  const p = pianoStudio({ ...argsPrestito({ Fisica: "2026-11-21", Analisi: "2026-12-10" }), manuali: conFissa });
  assert.ok(testi(p, "2026-11-19").includes("File 3"));
  assert.deepEqual(p.nonCiStanno, []);
  assert.deepEqual(dove(p, "Fisica").filter(([k]) => k >= "2026-11-17").map(([, t]) => t).sort(), ["File 1", "File 2", "File 3"]);
});

test("una spunta data su uno schermo indietro non toglie quella già salvata altrove (1 dic 2026)", () => {
  const voce = { tipo: "manuale", materia: "Fisica", testo: "File 06", manuale: true, stato: "da fare" };
  const giaFatta = { unita: {}, altro: ["manuale|Fisica|2026-11-16|File 06"] };
  assert.deepEqual(fattiDopoToggle(giaFatta, "2026-11-16", voce).altro, ["manuale|Fisica|2026-11-16|File 06"]);
  assert.deepEqual(fattiDopoToggle({ unita: {}, altro: [] }, "2026-11-16", { ...voce, stato: "fatto" }).altro, []);
});
