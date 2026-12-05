import { test } from "node:test";
import assert from "node:assert/strict";
import { goNoGo } from "../lib/goNoGo.js";

test("tutto a posto: GO", () => {
  const r = goNoGo({ costo: 20, spesaMese: 100, budgetMese: 400, oreSonno: 8, esame: { materia: "Fisica", giorni: 12 }, primoDomani: { ora: "11:00", titolo: "lezione" } });
  assert.equal(r.esito, "GO");
  assert.ok(r.voci.every((v) => v.stato === "ok"));
});

test("un motivo di stop basta per il NO-GO, e viene per primo", () => {
  const r = goNoGo({ costo: 90, spesaMese: 350, budgetMese: 400, oreSonno: 8 });
  assert.equal(r.esito, "NO-GO");
  assert.equal(r.voci[0].voce, "soldi");
  assert.match(r.voci[0].testo, /restano 50 €/);
  assert.equal(goNoGo({ esame: { materia: "Analisi", giorni: 1 } }).esito, "NO-GO");
  assert.equal(goNoGo({ oreSonno: 4.5 }).esito, "NO-GO");
});

test("due attenzioni fanno VALUTA, una sola resta GO", () => {
  assert.equal(goNoGo({ oreSonno: 6, esame: { materia: "Fisica", giorni: 3 } }).esito, "VALUTA");
  assert.equal(goNoGo({ oreSonno: 6 }).esito, "GO");
  assert.equal(goNoGo({ oreSonno: 6, primoDomani: { ora: "08:30", titolo: "Analisi" } }).esito, "VALUTA");
});

test("dati mancanti non contano: senza budget, sonno o esami si giudica sul resto", () => {
  const r = goNoGo({ costo: 500 });
  assert.equal(r.esito, "GO");
  assert.ok(!r.voci.some((v) => v.voce === "soldi"), "senza budget impostato la voce soldi non c'è");
  assert.equal(goNoGo({ spesaMese: 450, budgetMese: 400 }).voci[0].stato, "attenzione", "budget già sforato");
});
