import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import regole from "../public/offline-regole.js";

const { siCoda, siTieneLettura, esito, MAX_TENTATIVI } = regole;

test("in coda solo le scritture semplici e giuste", () => {
  assert.ok(siCoda("POST", "/api/capture"));
  assert.ok(siCoda("post", "/api/tasks"));
  assert.ok(siCoda("POST", "/api/tasks/abc-123/complete"));
  assert.ok(siCoda("POST", "/api/habits"));
  assert.ok(siCoda("POST", "/api/expenses"));
  assert.ok(!siCoda("DELETE", "/api/tasks"));                  // un'eliminazione rimandata sorprenderebbe
  assert.ok(!siCoda("POST", "/api/capture/undo"));
  assert.ok(!siCoda("POST", "/api/ricerche"));                 // chiama il modello: solo da un gesto, in diretta
  assert.ok(!siCoda("POST", "/api/documenti/analizza"));
  assert.ok(!siCoda("GET", "/api/tasks"));
});

test("le letture da tenere sono i dati di casa, non i servizi esterni", () => {
  for (const p of ["/api/profile", "/api/tasks", "/api/habits", "/api/health/shopping-list", "/api/expenses"]) assert.ok(siTieneLettura(p), p);
  for (const p of ["/api/sport", "/api/f1", "/api/markets", "/api/medicines", "/api/today-summary"]) assert.ok(siTieneLettura(p), p);
  for (const p of ["/api/auth/login", "/api/ricerche", "/api/mcp", "/api/jarvis", "/api/voice", "/api/cron/ricerche", "/api/bank"]) assert.ok(!siTieneLettura(p), p);
  assert.ok(siCoda("PATCH", "/api/profile"));
});

test("l'esito di un tentativo: togli, riprova o fermati", () => {
  assert.equal(esito(200, 0), "togli");
  assert.equal(esito(202, 0), "togli");
  assert.equal(esito(400, 0), "togli");                        // richiesta sbagliata: inutile rimandarla
  assert.equal(esito(401, 0), "fermati");                      // sessione scaduta: niente si perde
  assert.equal(esito(500, 0), "riprova");
  assert.equal(esito(429, 1), "riprova");
  assert.equal(esito(500, MAX_TENTATIVI - 1), "togli");        // dopo troppi tentativi non blocca più la coda
});

test("il service worker usa queste regole e non ne ha di sue", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('importScripts("/offline-regole.js")'));
  assert.ok(sw.includes("OfflineRegole.siCoda") && sw.includes("OfflineRegole.esito"));
});
