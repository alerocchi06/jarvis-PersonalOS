import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDataOra } from "../lib/classifyRules.js";
import { istanteLocale, correggiOraLocale } from "../lib/date.js";
import { extractHealthMetrics } from "../lib/healthCapture.js";
import { appuntamentiDaTogliere, destinazioneSicura } from "../lib/catturaRegole.js";

// Su Vercel l'orologio è in UTC: le ore dette a voce sono ore italiane.
process.env.TZ = "UTC";

test("istanteLocale: le 15 italiane, d'inverno e d'estate", () => {
  assert.equal(istanteLocale(2026, 12, 9, 15, 0).toISOString(), "2026-12-09T14:00:00.000Z");
  assert.equal(istanteLocale(2026, 7, 9, 15, 0).toISOString(), "2026-07-09T13:00:00.000Z");
});

test("regole di riserva: 'domani alle 15' è alle 15 italiane", () => {
  const d = new Date(resolveDataOra("domani alle 15 dentista", new Date("2026-12-08T10:00:00Z")));
  assert.equal(d.toISOString(), "2026-12-09T14:00:00.000Z");
});

test("regole di riserva: dopo mezzanotte italiana 'domani' conta dal giorno italiano", () => {
  // 00:30 del 9 dicembre in Italia, ancora l'8 per il server
  const d = new Date(resolveDataOra("domani alle 10 riunione", new Date("2026-12-08T23:30:00Z")));
  assert.equal(d.toISOString(), "2026-12-10T09:00:00.000Z");
});

test("il modello che scrive +02:00 d'inverno non sposta l'appuntamento di un'ora", () => {
  assert.equal(correggiOraLocale("2026-12-09T15:00:00+02:00"), "2026-12-09T14:00:00.000Z");
  assert.equal(correggiOraLocale("2026-12-09T15:00:00"), "2026-12-09T14:00:00.000Z");
  assert.equal(correggiOraLocale("2026-12-09T14:00:00Z"), "2026-12-09T14:00:00.000Z"); // già UTC: resta
  assert.equal(correggiOraLocale("boh"), null);
});

test("pesare il cibo o il carico in palestra non cambia il tuo peso", () => {
  assert.equal(extractHealthMetrics("pesato 80 g di riso"), null);
  assert.equal(extractHealthMetrics("oggi panca 100 kg"), null);
  assert.equal(extractHealthMetrics("comprato 25 kg di crocchette"), null);
  assert.deepEqual(extractHealthMetrics("peso 72,5"), { weight: 72.5 });
  assert.deepEqual(extractHealthMetrics("72 kg stamattina"), { weight: 72 });
  assert.deepEqual(extractHealthMetrics("pesato 71"), { weight: 71 });
});

test("'cancella il dentista' toglie il prossimo, non quello già passato", () => {
  const adesso = new Date("2026-12-08T10:00:00Z");
  const lista = [
    { id: "vecchio", title: "Dentista", start: "2026-10-01T10:00:00Z" },
    { id: "dopo", title: "Dentista", start: "2027-02-20T10:00:00Z" },
    { id: "prossimo", title: "Dentista", start: "2026-12-20T10:00:00Z" },
  ];
  assert.equal(appuntamentiDaTogliere(lista, { paroleChiave: "il dentista" }, adesso)[0].id, "prossimo");
});

test("le parole corte ('di', 'il') non bastano per scegliere un appuntamento", () => {
  const lista = [{ id: "a", title: "Riunione di lavoro", start: "2026-12-20T10:00:00Z" }];
  assert.deepEqual(appuntamentiDaTogliere(lista, { paroleChiave: "il dentista di Marco" }, new Date("2026-12-08T10:00:00Z")), []);
});

test("un debito senza persona o un appuntamento senza data diventano un task, non spariscono", () => {
  assert.equal(destinazioneSicura({ destinazione: "debiti", persona: null, importo: 50, tipoMovimento: "credito" }), "task");
  assert.equal(destinazioneSicura({ destinazione: "calendario", dataOra: null }), "task");
  assert.equal(destinazioneSicura({ destinazione: "debiti", persona: "Marco", importo: 50, tipoMovimento: "credito" }), "debiti");
  assert.equal(destinazioneSicura({ destinazione: "finanze" }), "finanze");
});

test("'oggi' comincia a mezzanotte italiana, non all'una o alle due", async () => {
  const { inizioGiorno } = await import("../lib/date.js");
  assert.equal(inizioGiorno("2026-12-08"), "2026-12-07T23:00:00.000Z");
  assert.equal(inizioGiorno("2026-07-08"), "2026-07-07T22:00:00.000Z");
});

test("l'orario di un invito fotografato (senza fuso) è quello italiano", () => {
  assert.equal(correggiOraLocale("2026-12-09T21:00:00"), "2026-12-09T20:00:00.000Z");
  assert.equal(correggiOraLocale("2026-12-09T20:00:00.000Z"), "2026-12-09T20:00:00.000Z");
});
