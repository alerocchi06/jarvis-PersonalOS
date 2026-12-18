import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiTutto, esigi } from "../lib/storeParts/letture.js";
import { tabelleDaSostituire, campiExtraProfilo } from "../lib/storeParts/ripristino.js";
import { leggiConRiprova, client } from "../lib/storeParts/db.js";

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

test("leggiTutto ha un tetto massimo di pagine e non entra mai in ciclo infinito", async () => {
  let giri = 0;
  const { data, error } = await leggiTutto(() => ({
    range: async () => {
      giri += 1;
      return { data: Array.from({ length: 10 }, (_, i) => ({ id: i })), error: null };
    },
  }), 10, 3);
  assert.equal(data, null);
  assert.ok(error);
  assert.equal(giri, 3);
});

test("leggiTutto rifiuta un passo non valido (<= 0)", async () => {
  const { data, error } = await leggiTutto(() => ({ range: async () => ({ data: [], error: null }) }), 0);
  assert.equal(data, null);
  assert.ok(error);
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

test("leggiConRiprova: riprova su 500, 429 e 401 issued-at-future, non riprova su POST o 401 normale", async () => {
  const noWait = { delayMs: () => 0 };
  let n = 0;
  const r500 = await leggiConRiprova("u", {}, true, {
    ...noWait,
    fetchImpl: async () => (++n === 1 ? new Response("ko", { status: 500 }) : new Response("ok", { status: 200 })),
  });
  assert.equal(r500.status, 200);
  assert.equal(n, 2);

  let n429 = 0;
  const r429 = await leggiConRiprova("u", {}, true, {
    ...noWait,
    fetchImpl: async () => (++n429 === 1 ? new Response("slow", { status: 429 }) : new Response("ok", { status: 200 })),
  });
  assert.equal(r429.status, 200);
  assert.equal(n429, 2);

  let n401 = 0;
  const r401 = await leggiConRiprova("u", {}, true, {
    ...noWait,
    fetchImpl: async () => (++n401 === 1 ? new Response("JWT issued at future", { status: 401 }) : new Response("ok", { status: 200 })),
  });
  assert.equal(r401.status, 200);
  assert.equal(n401, 2);

  let nAuth = 0;
  const rAuth = await leggiConRiprova("u", {}, true, {
    ...noWait,
    fetchImpl: async () => { nAuth += 1; return new Response("invalid token", { status: 401 }); },
  });
  assert.equal(rAuth.status, 401);
  assert.equal(nAuth, 1);

  let nPost = 0;
  const rPost = await leggiConRiprova("u", { method: "POST" }, false, {
    ...noWait,
    fetchImpl: async () => { nPost += 1; return new Response("ko", { status: 500 }); },
  });
  assert.equal(rPost.status, 500);
  assert.equal(nPost, 1);
});

test("client() riutilizza la stessa istanza a parità di variabili e la ricrea se cambiano", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://esempio-uno.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "chiave-uno";
    const c1 = client();
    const c2 = client();
    assert.equal(c1, c2);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://esempio-due.supabase.co";
    const c3 = client();
    assert.notEqual(c3, c1);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});
