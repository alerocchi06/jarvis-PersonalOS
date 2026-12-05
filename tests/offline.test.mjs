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
  // il pacchetto delle letture della Home non si tiene: offline si ripiega sulle letture singole, che il service worker ha già
  assert.ok(!siTieneLettura("/api/insieme"));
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

// 1 dic 2026: un salvataggio del profilo rimandato dopo (anche solo al nuovo accesso) cancellava le spunte date intanto
test("profilo rimandato: si aggiunge la propria spunta senza togliere quelle date intanto", () => {
  const { unisci3 } = regole;
  const base = { studyPlan: { fatti: { altro: ["a"], unita: {} }, da: "2026-11-02" }, exams: [{ id: 1, topics: [{ id: "t", done: false }] }] };
  const mio = { studyPlan: { fatti: { altro: ["a", "b"], unita: {} }, da: "2026-11-02" }, exams: [{ id: 1, topics: [{ id: "t", done: false }] }] };
  const server = { studyPlan: { fatti: { altro: ["a", "c", "d"], unita: {} }, da: "2026-11-02" }, exams: [{ id: 1, topics: [{ id: "t", done: true }] }, { id: 2 }], arredo: { x: 1 } };
  const r = unisci3(base, mio, server);
  assert.deepEqual(r.studyPlan.fatti.altro, ["a", "c", "d", "b"]);
  assert.equal(r.exams[0].topics[0].done, true);      // spuntato altrove: resta
  assert.equal(r.exams.length, 2);
  assert.deepEqual(r.arredo, { x: 1 });
});

test("profilo rimandato: una spunta tolta allora resta tolta, le altre no", () => {
  const { unisci3 } = regole;
  const r = unisci3({ altro: ["a", "b"] }, { altro: ["a"] }, { altro: ["a", "b", "c"] });
  assert.deepEqual(r.altro, ["a", "c"]);
});

test("profilo rimandato senza base (in coda da prima): non si toglie niente", () => {
  const { unisci3 } = regole;
  const r = unisci3(undefined, { fatti: { altro: ["a", "b"] }, nome: "x" }, { fatti: { altro: ["a", "c"] }, nome: "y" });
  assert.deepEqual(r.fatti.altro, ["a", "c", "b"]);
  assert.equal(r.nome, "x");
});

test("profilo rimandato: un campo semplice cambiato solo da lui vince, se non cambiato vale il server", () => {
  const { unisci3 } = regole;
  assert.equal(unisci3("a", "b", "a"), "b");
  assert.equal(unisci3("a", "a", "c"), "c");
  assert.deepEqual(unisci3([{ id: 1 }, { id: 2 }], [{ id: 1 }], [{ id: 1 }, { id: 2 }, { id: 3 }]), [{ id: 1 }, { id: 3 }]);
});

test("il service worker rimanda il profilo sopra la copia di adesso", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /OfflineRegole\.unisci3\(/);
  assert.match(sw, /baseProfilo\(corpo\)/);
});

test("un task completato offline si segna fatto anche nella copia salvata; se è già fatto non cambia", () => {
  const lista = [{ id: "a", title: "Pane", completedAt: null }, { id: "b", title: "Latte", completedAt: "2026-12-01T10:00:00.000Z" }];
  const nuova = regole.segnaFatto(lista, "a", "2026-12-05T09:00:00.000Z");
  assert.equal(nuova[0].completedAt, "2026-12-05T09:00:00.000Z");
  assert.equal(lista[0].completedAt, null, "la lista di partenza non si tocca");
  assert.equal(regole.segnaFatto(lista, "b", "2026-12-05T09:00:00.000Z"), null);
  assert.equal(regole.segnaFatto(lista, "zzz", "x"), null);
  assert.equal(regole.segnaFatto({ non: "una lista" }, "a", "x"), null);
});
