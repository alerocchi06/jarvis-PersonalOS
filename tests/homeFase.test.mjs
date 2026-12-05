import { test } from "node:test";
import assert from "node:assert/strict";
import { faseDelGiorno, pastoDellaFase, prossimoPastoDaFare, ordineRiquadri, fraseDellaFase, chiusuraDelGiorno } from "../lib/homeFase.js";

const dieta = {
  fixed: { colazioneDolce: "Latte e biscotti", colazioneSalata: "Pane e uova", spuntinoPomeriggioLeggero: "Frutta", spuntinoPomeriggioSostanzioso: "Yogurt e noci" },
  weekly: { lunedi: { pranzo: "Pasta al pomodoro.", cena: "Pollo e patate" } },
};

test("le ore si dividono nei cinque momenti", () => {
  const atteso = { 0: "tardi", 4: "tardi", 5: "mattina", 10: "mattina", 11: "pranzo", 14: "pranzo", 15: "pomeriggio", 18: "pomeriggio", 19: "cena", 21: "cena", 22: "notte", 23: "notte" };
  for (const [ora, fase] of Object.entries(atteso)) assert.equal(faseDelGiorno(Number(ora)), fase, `ora ${ora}`);
});

test("il pasto del momento segue la dieta e la palestra", () => {
  const p = pastoDellaFase("pranzo", { dieta, gym: {}, giornoSettimana: "lunedi", pasti: [] });
  assert.deepEqual([p.chiave, p.testo, p.fatto], ["pranzo", "Pasta al pomodoro.", false]);
  assert.equal(pastoDellaFase("mattina", { dieta, gym: { lunedi: "mattina" }, giornoSettimana: "lunedi" }).testo, "Pane e uova");
  assert.equal(pastoDellaFase("mattina", { dieta, gym: { lunedi: "riposo" }, giornoSettimana: "lunedi" }).testo, "Latte e biscotti");
  assert.equal(pastoDellaFase("pomeriggio", { dieta, gym: { lunedi: "sera" }, giornoSettimana: "lunedi" }).testo, "Yogurt e noci");
  assert.equal(pastoDellaFase("pomeriggio", { dieta, gym: {}, giornoSettimana: "lunedi" }).testo, "Frutta");
});

test("un pasto già registrato risulta fatto; senza dieta o di notte non c'è nulla", () => {
  const p = pastoDellaFase("cena", { dieta, giornoSettimana: "lunedi", pasti: [{ dietMealKey: "cena", calories: 650 }] });
  assert.deepEqual([p.fatto, p.kcal], [true, 650]);
  assert.equal(pastoDellaFase("notte", { dieta, giornoSettimana: "lunedi" }), null);
  assert.equal(pastoDellaFase("pranzo", { dieta: null, giornoSettimana: "lunedi" }), null);
  assert.equal(pastoDellaFase("pranzo", { dieta, giornoSettimana: "martedi" }), null, "nessun pranzo previsto quel giorno");
});

test("il prossimo pasto da segnare salta quelli già fatti e di notte non c'è", () => {
  const ctx = { dieta, gym: {}, giornoSettimana: "lunedi", pasti: [{ dietMealKey: "pranzo" }] };
  assert.equal(prossimoPastoDaFare("pranzo", ctx).chiave, "spuntinoPomeriggio", "il pranzo è già segnato: si passa allo spuntino");
  assert.equal(prossimoPastoDaFare("pomeriggio", { ...ctx, pasti: [{ dietMealKey: "spuntinoPomeriggio" }] }).chiave, "cena");
  assert.equal(prossimoPastoDaFare("notte", ctx), null);
  assert.equal(prossimoPastoDaFare("cena", { ...ctx, pasti: [{ dietMealKey: "cena" }] }), null);
});

test("l'ordine dei riquadri: il pasto è in cima solo se c'è e non è già segnato", () => {
  const da = { chiave: "pranzo", fatto: false };
  assert.equal(ordineRiquadri("pranzo", { pasto: da })[0], "pasto");
  assert.equal(ordineRiquadri("pranzo", { pasto: { ...da, fatto: true } })[0], "impegno");
  assert.ok(!ordineRiquadri("pranzo", { pasto: null }).includes("pasto"));
  assert.equal(ordineRiquadri("mattina")[0], "impegno");
  assert.equal(ordineRiquadri("notte", { domani: "09:00" })[0], "chiusura");
  assert.ok(!ordineRiquadri("notte", { domani: null }).includes("domani"));
  // senza la chiusura (nuova struttura): la sera il grande è domani, o il prossimo impegno; mai "chiusura", sempre 4, task nello slot largo
  for (const domani of ["09:00", null]) {
    const o = ordineRiquadri("notte", { domani, senzaChiusura: true });
    assert.ok(!o.includes("chiusura"));
    assert.equal(o.length, 4);
    assert.equal(o[1], "task");
    assert.equal(o[0], domani ? "domani" : "impegno");
  }
  assert.deepEqual(ordineRiquadri("mattina", { senzaChiusura: true }), ordineRiquadri("mattina"));
  for (const f of ["mattina", "pranzo", "pomeriggio", "cena", "notte", "tardi"]) {
    assert.equal(ordineRiquadri(f).length, 4, `${f}: sempre quattro riquadri`);
    for (const opz of [{}, { pasto: da }, { pasto: { ...da, fatto: true } }, { domani: "09:00" }]) assert.equal(ordineRiquadri(f, opz)[1], "task", `${f}: i task stanno nello slot largo`);
  }
  assert.equal(ordineRiquadri("notte", { domani: null }).length, 4);
});

test("le frasi", () => {
  assert.equal(fraseDellaFase("mattina", { base: "Hai 3 impegni." }), "Buongiorno. Hai 3 impegni.");
  assert.equal(fraseDellaFase("tardi", { base: "Hai 1 impegno." }), "È tardi. Hai 1 impegno.", "dopo mezzanotte si guarda avanti, non si chiude la giornata");
  assert.equal(fraseDellaFase("tardi"), "È tardi.");
  assert.equal(ordineRiquadri("tardi")[0], "impegno");
  assert.equal(fraseDellaFase("pranzo", { pasto: { testo: "Pasta al pomodoro.", fatto: false } }), "È ora di pranzo.");
  assert.equal(fraseDellaFase("cena", { pasto: { testo: "x", fatto: false }, daFare: 2 }), "È ora di cena. Dopo ti restano 2 task.");
  assert.match(fraseDellaFase("pranzo", { pasto: { testo: "x", fatto: true } }), /^Pranzo registrato\./, "il pranzo è maschile");
  assert.match(fraseDellaFase("cena", { pasto: { testo: "x", fatto: true }, daFare: 2, prossimoImpegno: "21:00" }), /Cena registrata\. Restano 2 task\. Il prossimo impegno è alle 21:00\./);
  assert.equal(fraseDellaFase("pomeriggio", { daFare: 0 }), "Niente più da fare per oggi.");
  assert.match(fraseDellaFase("pomeriggio", { daFare: 1, acqua: { valore: 2, obiettivo: 8 } }), /Ti restano 1 task\. Acqua: 2 su 8\./);
  assert.doesNotMatch(fraseDellaFase("pomeriggio", { daFare: 1, acqua: { valore: 7, obiettivo: 8 } }), /Acqua/);
  const c = chiusuraDelGiorno({ taskFatti: 3, abitudiniFatte: 2, abitudiniTotali: 4 });
  assert.equal(fraseDellaFase("notte", { chiusura: c, domaniPrimo: "09:00" }), "Oggi: 3 task chiusi, 2 abitudini su 4. Domani il primo impegno è alle 09:00.");
  assert.equal(fraseDellaFase("notte", { chiusura: chiusuraDelGiorno({}) }), "Giornata tranquilla.");
});

test("la domenica sera la frase chiude anche la settimana, gli altri giorni no", () => {
  const c = chiusuraDelGiorno({ taskFatti: 1, abitudiniFatte: 2, abitudiniTotali: 4 });
  assert.equal(fraseDellaFase("notte", { chiusura: c, domenica: true, settimana: 5, domaniPrimo: "09:00" }), "Oggi: 1 task chiuso, 2 abitudini su 4. La settimana si chiude con 5 giorni su 7 di abitudini. Domani il primo impegno è alle 09:00.");
  assert.equal(fraseDellaFase("notte", { chiusura: c, domenica: false, settimana: 5 }), "Oggi: 1 task chiuso, 2 abitudini su 4.");
  assert.equal(fraseDellaFase("notte", { chiusura: c, domenica: true, settimana: 0 }), "Oggi: 1 task chiuso, 2 abitudini su 4.", "senza giorni di abitudini non si dice");
  assert.match(fraseDellaFase("notte", { chiusura: c, domenica: true, settimana: 1 }), /1 giorno su 7/);
});

test("la chiusura elenca solo ciò che manca", () => {
  const c = chiusuraDelGiorno({ daFare: 1, abitudiniFatte: 3, abitudiniTotali: 4, acqua: { valore: 6, obiettivo: 8 } });
  assert.deepEqual(c.mancano, ["1 task aperto", "1 abitudine", "2 bicchieri d'acqua"]);
  assert.equal(c.tuttoFatto, false);
  assert.equal(chiusuraDelGiorno({ abitudiniFatte: 4, abitudiniTotali: 4 }).tuttoFatto, true);
});
