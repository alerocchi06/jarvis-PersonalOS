import test from "node:test";
import assert from "node:assert/strict";
import { scene } from "../lib/jarvisVivo.js";

test("c'è sempre il saluto, e il nome si legge", () => {
  const s = scene("mattina", { nome: "Ale" });
  assert.equal(s[0].id, "saluto");
  assert.match(s[0].testo, /Buongiorno, Ale/);
});
test("i task: numero, ritardo, e giornata libera", () => {
  assert.equal(scene("mattina", { daFare: [{}, {}], ritardo: 1 }).find((x) => x.id === "task").grande, "2");
  assert.match(scene("mattina", { daFare: [{}, {}], ritardo: 1 }).find((x) => x.id === "task").testo, /una è in ritardo/);
  assert.match(scene("mattina", { daFare: [] }).find((x) => x.id === "task").testo, /Giornata libera/);
});
test("l'acqua e la striscia", () => {
  const s = scene("pomeriggio", { acqua: { valore: 3, obiettivo: 8 }, striscia: 5 });
  assert.equal(s.find((x) => x.id === "acqua").grande, "3/8");
  assert.equal(s.find((x) => x.id === "striscia").grande, "5");
  assert.equal(scene("pomeriggio", { striscia: 1 }).some((x) => x.id === "striscia"), false);
});
test("il pasto sparisce in modalità privata e quando è già segnato", () => {
  const dieta = { fixed: { colazioneDolce: "Latte", colazioneSalata: "Pane" }, weekly: {} };
  const base = { dieta, gym: {}, giornoSettimana: "lunedi", pasti: [] };
  assert.equal(scene("mattina", base).some((x) => x.id === "pasto"), true);
  assert.equal(scene("mattina", base, { privato: true }).some((x) => x.id === "pasto"), false);
  assert.equal(scene("mattina", { ...base, pasti: [{ dietMealKey: "colazione" }] }).some((x) => x.id === "pasto"), false);
});

import { battutaSchermata, salutoBreve, battutaAcqua, battutaTask } from "../lib/jarvisVivo.js";
test("le battute per schermata, acqua e task", () => {
  assert.equal(battutaSchermata("home", "mattina", { ok: true }), "");
  assert.match(battutaSchermata("crm", "mattina", { ok: true, daFare: [{}, {}] }), /2 cose da fare/);
  assert.equal(battutaSchermata("crm", "mattina", { ok: false, daFare: [{}] }), "");
  assert.match(battutaAcqua(3, 8), /numero 3.*5/);
  assert.match(battutaAcqua(8, 8), /raggiunto/);
  assert.match(battutaTask(3, 2), /restano 2 task/);
  assert.match(battutaTask(1, 0), /Giornata chiusa/);
  assert.equal(battutaTask(2, 3), "");
  assert.match(salutoBreve("mattina", { nome: "Ale", daFare: [{}] }), /Buongiorno, Ale\. Hai 1 cosa da fare/);
});
