import { test } from "node:test";
import assert from "node:assert/strict";
import { rettaIdeale, pesoIdeale, statoPeso, andamentoPeso, propostaDieta, giorniTra, aggiungiGiorni, KCAL_MINIME } from "../lib/pesoObiettivo.js";

const goal = { target: 80, startWeight: 90, startDate: "2026-11-01", targetDate: "2027-02-09" }; // 100 giorni: -10 kg → -0,7 kg a settimana
const serie = (pesoIniziale, kgAlGiorno, n = 14, fine = "2026-11-14") =>
  Array.from({ length: n }, (_, i) => { const d = aggiungiGiorni(fine, -(n - 1 - i)); return { date: d, weight: Math.round((pesoIniziale + kgAlGiorno * i) * 100) / 100 }; });

test("giorni tra due date e somma di giorni", () => {
  assert.equal(giorniTra("2026-10-31", "2026-11-01"), 1);
  assert.equal(aggiungiGiorni("2026-12-30", 3), "2027-01-02");
});

test("la retta ideale usa la data, oppure un ritmo prudente se manca", () => {
  const r = rettaIdeale(goal);
  assert.equal(r.giorni, 100);
  assert.equal(Math.round(r.kgSettimana * 100) / 100, -0.7);
  assert.equal(Math.round(pesoIdeale(r, "2026-12-11") * 10) / 10, 86);        // 40 giorni: -4 kg
  assert.equal(pesoIdeale(r, "2030-01-01"), 80);                              // fermo all'obiettivo
  const senzaData = rettaIdeale({ target: 85, startWeight: 90, startDate: "2026-11-01" });   // -5 kg a 0,5/sett = 70 giorni
  assert.equal(senzaData.giorni, 70);
  const aumento = rettaIdeale({ target: 72, startWeight: 70, startDate: "2026-11-01" });     // +2 kg a 0,25/sett = 56 giorni
  assert.equal(aumento.giorni, 56);
  assert.equal(rettaIdeale(null), null);
  assert.equal(rettaIdeale({ target: 90, startWeight: 90, startDate: "2026-11-01" }), null);
});

test("dove sei rispetto alla retta: avanti, indietro, in linea, arrivato", () => {
  const r = rettaIdeale(goal);
  assert.equal(statoPeso(r, { date: "2026-12-11", weight: 85 }).lato, "avanti");   // dovresti essere a 86
  assert.match(statoPeso(r, { date: "2026-12-11", weight: 87.5 }).testo, /1,5 kg indietro/);
  assert.equal(statoPeso(r, { date: "2026-12-11", weight: 86.1 }).lato, "in linea");
  assert.equal(statoPeso(r, { date: "2027-01-01", weight: 79.5 }).arrivato, true);
  assert.equal(statoPeso(r, null), null);
});

test("il ritmo reale: servono almeno 4 pesate su 6 giorni", () => {
  const a = andamentoPeso(serie(90, -0.1), "2026-11-14");
  assert.equal(Math.round(a.kgSettimana * 100) / 100, -0.7);
  assert.equal(andamentoPeso(serie(90, -0.1, 3), "2026-11-14"), null);
  assert.equal(andamentoPeso([{ date: "2026-11-13", weight: 90 }, { date: "2026-11-14", weight: 90 }, { date: "2026-11-12", weight: 90 }, { date: "2026-11-11", weight: 90 }], "2026-11-14"), null);
});

test("proposta: cali troppo piano → mangi meno, entro 300 kcal e 50 per volta", () => {
  const p = propostaDieta({ pesi: serie(90, -0.03), goal, kcalAttuale: 2200, oggi: "2026-11-14" });   // -0,21/sett contro -0,7 voluto
  assert.equal(p.stato, "riduci");
  assert.ok(p.cambio < 0 && p.cambio >= -300 && p.cambio % 50 === 0, `cambio ${p.cambio}`);
  assert.equal(p.kcalNuovo, 2200 + p.cambio);
  assert.match(p.motivo, /cala di 0,21 kg a settimana/);
});

test("proposta: cali troppo in fretta → puoi aggiungere un po'", () => {
  const p = propostaDieta({ pesi: serie(90, -0.2), goal, kcalAttuale: 2000, oggi: "2026-11-14" });    // -1,4/sett contro -0,7
  assert.equal(p.stato, "aumenta");
  assert.ok(p.cambio > 0 && p.cambio <= 300);
});

test("proposta: in linea, al minimo, pochi dati, nessun obiettivo, arrivato", () => {
  assert.equal(propostaDieta({ pesi: serie(90, -0.1), goal, kcalAttuale: 2000, oggi: "2026-11-14" }).stato, "in-linea");
  const minimo = propostaDieta({ pesi: serie(90, 0), goal, kcalAttuale: KCAL_MINIME, oggi: "2026-11-14" });
  assert.equal(minimo.stato, "al-minimo");
  assert.equal(propostaDieta({ pesi: serie(90, 0), goal, kcalAttuale: 1450, oggi: "2026-11-14" }).kcalNuovo, KCAL_MINIME);
  assert.equal(propostaDieta({ pesi: serie(90, -0.1, 2), goal, kcalAttuale: 2000, oggi: "2026-11-14" }).stato, "pochi-dati");
  assert.equal(propostaDieta({ pesi: [], goal: null, kcalAttuale: 2000, oggi: "2026-11-14" }).stato, "nessun-obiettivo");
  assert.equal(propostaDieta({ pesi: [{ date: "2026-11-14", weight: 79 }], goal, kcalAttuale: 2000, oggi: "2026-11-14" }).stato, "arrivato");
});

test("un ritmo scelto troppo alto viene segnalato", () => {
  const presto = { target: 70, startWeight: 90, startDate: "2026-11-01", targetDate: "2026-12-01" };   // -20 kg in 30 giorni
  const p = propostaDieta({ pesi: serie(90, -0.1), goal: presto, kcalAttuale: 2000, oggi: "2026-11-14" });
  assert.match(p.avviso, /molto alto/);
});
