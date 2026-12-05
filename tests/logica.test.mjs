import { test } from "node:test";
import assert from "node:assert/strict";
import { extractAmount, classifyWithRules } from "../lib/classifyRules.js";
import { periodForTime, PERIODS } from "../lib/medicineSchedule.js";
import { fractionDigits } from "../lib/money.js";
import { getDateKey, getHourOf } from "../lib/date.js";

// --- importi -------------------------------------------------------------

test("importi semplici, con euro, con simbolo e con virgola", () => {
  assert.equal(extractAmount("15 euro"), 15);
  assert.equal(extractAmount("€15,50"), 15.5);
  assert.equal(extractAmount("ho speso 15.50 euro"), 15.5);
  assert.equal(extractAmount("luigi debito 160"), 160);
});

test("il punto delle migliaia non diventa un decimale", () => {
  assert.equal(extractAmount("bonifico 1.000 euro"), 1000);
  assert.equal(extractAmount("affitto €1.250,50"), 1250.5);
  assert.equal(extractAmount("2.500 euro"), 2500);
});

test("senza cifre non c'è importo", () => {
  assert.equal(extractAmount("chiamare Marco"), null);
});

// --- regole di riserva ----------------------------------------------------

test("debito e credito si distinguono dal verbo", () => {
  const debito = classifyWithRules("gli devo 20 euro");
  assert.equal(debito.destinazione, "debiti");
  assert.equal(debito.tipoMovimento, "debito");
  assert.equal(debito.importo, 20);
  const credito = classifyWithRules("Marco mi deve 50");
  assert.equal(credito.destinazione, "debiti");
  assert.equal(credito.tipoMovimento, "credito");
});

test("una spesa va in finanze e la carta di mamma esce dal patrimonio", () => {
  const spesa = classifyWithRules("pagato 30 euro di benzina");
  assert.equal(spesa.destinazione, "finanze");
  assert.equal(spesa.importo, 30);
  assert.equal(spesa.escludiPatrimonio, false);
  assert.equal(classifyWithRules("spesa 12 euro con la carta di mamma").escludiPatrimonio, true);
});

test("una frase senza indizi resta un task e non inventa un appuntamento", () => {
  const r = classifyWithRules("comprare il pane");
  assert.equal(r.destinazione, "task");
  assert.equal(r.dataOra, null);
  assert.equal(r.importo, null);
});

test("un appuntamento senza giorno non finisce in calendario", () => {
  assert.notEqual(classifyWithRules("dentista").destinazione, "calendario");
});

test("un appuntamento con giorno e ora va in calendario con data valida", () => {
  const r = classifyWithRules("dentista domani alle 15");
  assert.equal(r.destinazione, "calendario");
  assert.ok(!Number.isNaN(Date.parse(r.dataOra)));
  assert.equal(r.importo, null);
});

test("il titolo lungo viene accorciato a 80 caratteri al massimo", () => {
  const r = classifyWithRules("a".repeat(200));
  assert.ok(r.titolo.length <= 80);
});

test("la risposta di riserva ha sempre tutti i campi attesi", () => {
  const r = classifyWithRules("qualsiasi cosa");
  for (const k of ["destinazione", "titolo", "urgenza", "importo", "sicurezza", "alternativa", "via"]) assert.ok(k in r, k);
  assert.equal(r.via, "regole");
});

// --- farmaci ---------------------------------------------------------------

test("l'orario libero di un farmaco cade in una delle tre fasce", () => {
  assert.equal(periodForTime("08:00"), "mattina");
  assert.equal(periodForTime("12:30"), "pomeriggio");
  assert.equal(periodForTime("17:59"), "pomeriggio");
  assert.equal(periodForTime("18:00"), "sera");
  assert.equal(periodForTime("sera"), "sera");
  assert.equal(periodForTime(""), "mattina");
  assert.equal(periodForTime(undefined), "mattina");
  for (const p of PERIODS) assert.equal(periodForTime(p), p);
});

// --- soldi e date ------------------------------------------------------------

test("le cifre tonde non hanno decimali, le altre sempre due", () => {
  assert.equal(fractionDigits(1000).maximumFractionDigits, 0);
  assert.equal(fractionDigits(494.5).minimumFractionDigits, 2);
  assert.equal(fractionDigits(-20).maximumFractionDigits, 0);
});

test("la data è quella del fuso di Roma, non UTC", () => {
  // 23:30 UTC del 30 giugno sono già le 01:30 del 1 luglio a Roma (estate).
  const tardi = new Date("2026-06-30T23:30:00Z");
  assert.equal(getDateKey(tardi), "2026-07-01");
  assert.equal(getHourOf(tardi), 1);
  // D'inverno la differenza è un'ora sola.
  assert.equal(getDateKey(new Date("2026-01-15T22:59:00Z")), "2026-01-15");
  assert.equal(getDateKey(new Date("2026-01-15T23:00:00Z")), "2026-01-16");
});

// --- costi ----------------------------------------------------------------------

import { estimateCost } from "../lib/apiCost.js";

test("il costo stimato conta ingresso, uscita, ricerche web e cache", () => {
  // listino Sonnet 5.5 (dic 2026): $2 / $10 per milione, lettura dalla cache $0,10, scrittura 1,25 volte l'ingresso
  assert.equal(estimateCost({ inputTokens: 1_000_000 }), 2);
  assert.equal(estimateCost({ outputTokens: 1_000_000 }), 10);
  assert.equal(estimateCost({ webSearches: 100 }), 1);
  assert.equal(estimateCost({ cacheReadTokens: 1_000_000 }), 0.1);
  assert.equal(estimateCost({ cacheWriteTokens: 1_000_000 }), 2.5);
  assert.equal(estimateCost({}), 0);
});

import { formatLocal } from "../lib/date.js";

test("un orario UTC si scrive nell'ora di Roma, ora legale compresa", () => {
  assert.equal(formatLocal("2026-11-06T15:30:00.000Z"), "ven 6 nov, 16:30");
  assert.equal(formatLocal("2026-07-10T10:00:00Z"), "ven 10 lug, 12:00");
  assert.equal(formatLocal("non è una data"), null);
});

import { withLocalTimes } from "../lib/localTimes.js";

test("gli orari UTC in un oggetto ricevono il gemello nell'ora di Roma", () => {
  const out = withLocalTimes({ gara: "GP Brasile", inizio: "2026-11-08T17:00:00Z", pilota: { nato: "1997-09-30" }, giri: [{ t: "2026-07-10T10:00:00+00:00" }] });
  assert.equal(out.inizio_locale, "dom 8 nov, 18:00");
  assert.equal(out.giri[0].t_locale, "ven 10 lug, 12:00");
  assert.equal(out.pilota.nato_locale, undefined);   // una data senza ora non è un istante
  assert.equal(out.inizio, "2026-11-08T17:00:00Z");  // l'originale resta
  assert.equal(withLocalTimes(null), null);
  assert.equal(withLocalTimes("testo"), "testo");
});

test("data e ora in due campi (F1) diventano un orario di Roma", () => {
  const out = withLocalTimes({ next: { name: "GP Brasile", date: "2026-11-08", time: "17:00:00Z" }, last: { date: "2026-11-01" } });
  assert.equal(out.next.inizio_locale, "dom 8 nov, 18:00");
  assert.equal(out.last.inizio_locale, undefined);
});

test("l'importo è il numero vicino a € o euro, non una quantità o un orario (brainstorming 5 dic, trovato da Gemini)", () => {
  assert.equal(extractAmount("eravamo in 2 e ho speso 30 euro"), 30);
  assert.equal(extractAmount("2 caffè 3 euro"), 3);
  assert.equal(extractAmount("pizza per 4 persone 48€"), 48);
  assert.equal(extractAmount("cena alle 21 pagata 35 euro"), 35);
  assert.equal(extractAmount("€ 12 per 3 biglietti"), 12);
  // senza valuta: si saltano orari e quantità, resta il numero vero
  assert.equal(extractAmount("Marco mi deve 50"), 50);
  assert.equal(extractAmount("alle 15:30 luigi debito 160"), 160);
  assert.equal(extractAmount("in 2 alle 9"), null);
});

test("le regole di riserva: lezioni ed esami con un giorno vanno in calendario, '48€' è una spesa", () => {
  assert.equal(classifyWithRules("lezione di analisi domani alle 9").destinazione, "calendario");
  assert.equal(classifyWithRules("esame di chimica giovedì alle 14").destinazione, "calendario");
  assert.equal(classifyWithRules("ripassare la lezione di analisi").destinazione, "task", "senza un giorno resta un task");
  const p = classifyWithRules("pizza per 4 persone 48€");
  assert.equal(p.destinazione, "finanze");
  assert.equal(p.importo, 48);
});

test("si chiede la divisione in più cose solo quando la frase sembra contenerne più di una", async () => {
  const { sembraPiuCose } = await import("../lib/captureTesti.js");
  assert.equal(sembraPiuCose("ho speso 30 euro per la cena con Marco e Giulia al ristorante in centro"), false, "lunga ma una cosa sola");
  assert.equal(sembraPiuCose("richiamare Marco per il progetto, comprare il latte e ricordami che sabato ho la palestra"), true);
  assert.equal(sembraPiuCose("devo finire la relazione di fisica entro venerdì e poi mandarla al professore di laboratorio"), true);
  assert.equal(sembraPiuCose("latte, uova"), false, "corta: mai");
});
