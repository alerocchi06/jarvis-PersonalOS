import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiTutto, esigi } from "../lib/storeParts/letture.js";
import { tabelleDaSostituire, campiExtraProfilo } from "../lib/storeParts/ripristino.js";

// Il database dà al massimo 1000 righe per domanda: qui un finto che fa lo stesso.
const finto = (righe, tetto = 1000) => () => ({
  range: async (da, a) => ({ data: righe.slice(da, Math.min(a + 1, da + tetto)), error: null }),
});

test("leggiTutto raccoglie tutte le righe oltre il tetto di 1000", async () => {
  const righe = Array.from({ length: 2300 }, (_, i) => ({ id: i }));
  const { data, error } = await leggiTutto(finto(righe));
  assert.equal(error, null);
  assert.equal(data.length, 2300);
  assert.equal(data[2299].id, 2299);
});

test("leggiTutto si ferma al primo errore e lo restituisce", async () => {
  const { data, error } = await leggiTutto(() => ({ range: async () => ({ data: null, error: { message: "rete giù" } }) }));
  assert.equal(data, null);
  assert.equal(error.message, "rete giù");
});

test("esigi: un errore di rete ferma tutto (mai righe vuote scambiate per vere)", () => {
  assert.throws(() => esigi({ data: null, error: { message: "fetch failed" } }, "daily_logs"), /daily_logs/);
});

test("esigi: tabella o colonna non ancora migrata resta una lista vuota, come prima", () => {
  assert.deepEqual(esigi({ data: null, error: { code: "42703", message: "column does not exist" } }, "x"), []);
  assert.deepEqual(esigi({ data: null, error: { code: "PGRST205", message: "schema cache" } }, "x"), []);
});

test("ripristino: un file che non è un backup viene rifiutato prima di cancellare", () => {
  assert.throws(() => tabelleDaSostituire({}), /backup/);
  assert.throws(() => tabelleDaSostituire({ profile: {} }), /backup/);
});

test("ripristino: si cancellano solo le tabelle che il file porta davvero", () => {
  const tabelle = tabelleDaSostituire({ profile: {}, tasks: [], debts: [] });
  assert.deepEqual(tabelle.sort(), ["debts", "tasks"]);
});

test("ripristino: obiettivo peso, regole e automazioni tornano; se il file non li ha non si toccano", () => {
  assert.deepEqual(campiExtraProfilo({ weightGoal: { target: 70 }, expenseRules: [1], automationRules: [] }), {
    weight_goal: { target: 70 }, expense_rules: [1], automation_rules: [],
  });
  assert.deepEqual(campiExtraProfilo({ name: "x" }), {});
});
