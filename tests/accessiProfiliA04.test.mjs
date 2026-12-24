import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { signAction, verifyAction } from "../lib/actionToken.js";
import { createSessionCookieValue, readSessionExpiry } from "../lib/auth.js";

test("A04 · gettoni azione legati al profilo: un gettone di utente-a è rifiutato su utente-b e utente-c", async () => {
  const secret = "segreto-test-a04";
  const t0 = Date.parse("2026-12-20T10:00:00Z");

  const tokenA = await signAction(
    secret,
    { kind: "sessione_studio", args: { id: "s1", materia: "Fisica", start: "2026-12-21T09:00:00Z" } },
    { now: t0, userId: "utente-a" }
  );

  // Valido solo per utente-a
  const okA = await verifyAction(secret, tokenA, { now: t0 + 1000, userId: "utente-a" });
  assert.equal(okA?.kind, "sessione_studio");
  assert.equal(okA?.uid, "utente-a");

  // Rifiutato su utente-b, utente-c e senza userId
  assert.equal(await verifyAction(secret, tokenA, { now: t0 + 1000, userId: "utente-b" }), null);
  assert.equal(await verifyAction(secret, tokenA, { now: t0 + 1000, userId: "utente-c" }), null);
  assert.equal(await verifyAction(secret, tokenA, { now: t0 + 1000 }), null);

  // Compatibilità: un gettone senza userId resta rifiutato se chi verifica pretende un userId specifico
  const tokenLegacy = await signAction(secret, { kind: "nota", args: {} }, { now: t0 });
  assert.equal(await verifyAction(secret, tokenLegacy, { now: t0 + 1000, userId: "utente-a" }), null);
  assert.equal((await verifyAction(secret, tokenLegacy, { now: t0 + 1000 }))?.kind, "nota");
});

test("A04 · tre profili sintetici con la stessa materia (Fisica) e orari diversi: elenco, modifica, allegato e annullamento isolati", async (t) => {
  // Simulazione in memoria della tabella appointments con filtro rigido user_id
  const righe = [
    { id: "ap-a", user_id: "utente-a", source: "studio-jarvis", title: "Fisica", start_at: "2026-12-21T09:00:00Z", end_at: "2026-12-21T10:00:00Z", created_at: "2026-12-20T08:00:00Z", documents: [], documents_count: 0, apple_event_url: null },
    { id: "ap-b", user_id: "utente-b", source: "studio-jarvis", title: "Fisica", start_at: "2026-12-21T11:00:00Z", end_at: "2026-12-21T12:00:00Z", created_at: "2026-12-20T08:00:00Z", documents: [], documents_count: 0, apple_event_url: null },
    { id: "ap-c", user_id: "utente-c", source: "studio-jarvis", title: "Fisica", start_at: "2026-12-21T15:00:00Z", end_at: "2026-12-21T16:00:00Z", created_at: "2026-12-20T08:00:00Z", documents: [], documents_count: 0, apple_event_url: null },
  ];

  globalThis.__A04_DB__ = { userId: "utente-a", righe };

  const mockDb = `
    function creaQuery(tabella) {
      const filtri = [];
      let op = "select";
      let payload = null;
      const api = {
        select() { return api; },
        update(p) { op = "update"; payload = p; return api; },
        delete() { op = "delete"; return api; },
        eq(col, val) { filtri.push((r) => r[col] === val); return api; },
        is(col, val) { filtri.push((r) => r[col] === val); return api; },
        maybeSingle() {
          const res = esegui();
          return Promise.resolve({ data: res[0] || null, error: null });
        },
        then(resolve) {
          resolve({ data: esegui(), error: null });
        },
      };
      function esegui() {
        if (tabella !== "appointments") return [];
        const db = globalThis.__A04_DB__.righe;
        const match = db.filter((r) => filtri.every((fn) => fn(r)));
        if (op === "select") return match.map((r) => ({ ...r }));
        if (op === "update") {
          for (const r of match) {
            Object.assign(r, payload);
            if (Array.isArray(payload.documents)) r.documents_count = payload.documents.length;
          }
          return match.map((r) => ({ ...r }));
        }
        if (op === "delete") {
          for (const m of match) {
            const i = db.indexOf(m);
            if (i >= 0) db.splice(i, 1);
          }
          return match.map((r) => ({ id: r.id }));
        }
        return [];
      }
      return api;
    }
    export const USER_ID = "utente-a";
    export function client() {
      return { from: (t) => creaQuery(t) };
    }
    export function conflittoStudio() {}
  `;

  const root = new URL("../", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/storeParts/db") return { url: "data:text/javascript," + encodeURIComponent(mockDb), shortCircuit: true };
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });

  t.after(() => {
    hooks.deregister();
    delete globalThis.__A04_DB__;
  });

  const { addAppointmentDocument, spostaSessioneStudio, annullaSessioneStudio } = await import("../lib/storeParts/mirate.js?a04=" + Date.now());

  // 1. utente-a NON può allegare un documento all'appuntamento di utente-b
  const docSuB = await addAppointmentDocument("ap-b", { id: "d1", name: "appunti.pdf" });
  assert.equal(docSuB, null);
  assert.equal(righe.find((r) => r.id === "ap-b").documents.length, 0);

  // 2. utente-a NON può spostare la sessione di utente-b né annullare quella di utente-c
  const spostaB = await spostaSessioneStudio(
    { id: "ap-b", createdAt: "2026-12-20T08:00:00Z", title: "Fisica", start: "2026-12-21T11:00:00Z", end: "2026-12-21T12:00:00Z" },
    { start: "2026-12-22T11:00:00Z", end: "2026-12-22T12:00:00Z" }
  );
  assert.equal(spostaB, false);
  assert.equal(righe.find((r) => r.id === "ap-b").start_at, "2026-12-21T11:00:00Z");

  const annullaC = await annullaSessioneStudio({
    id: "ap-c", createdAt: "2026-12-20T08:00:00Z", title: "Fisica", start: "2026-12-21T15:00:00Z", end: "2026-12-21T16:00:00Z",
  });
  assert.equal(annullaC, false);
  assert.ok(righe.some((r) => r.id === "ap-c"));

  // 3. utente-a può spostare e annullare SOLO la propria sessione ap-a
  const spostaA = await spostaSessioneStudio(
    { id: "ap-a", createdAt: "2026-12-20T08:00:00Z", title: "Fisica", start: "2026-12-21T09:00:00Z", end: "2026-12-21T10:00:00Z" },
    { start: "2026-12-22T09:00:00Z", end: "2026-12-22T10:00:00Z" }
  );
  assert.equal(spostaA, true);
  assert.equal(righe.find((r) => r.id === "ap-a").start_at, "2026-12-22T09:00:00Z");

  const annullaA = await annullaSessioneStudio({
    id: "ap-a", createdAt: "2026-12-20T08:00:00Z", title: "Fisica", start: "2026-12-22T09:00:00Z", end: "2026-12-22T10:00:00Z",
  });
  assert.equal(annullaA, true);
  assert.equal(righe.some((r) => r.id === "ap-a"), false);
  // utente-b e utente-c sono rimasti intatti
  assert.equal(righe.length, 2);
});

test("A04 · sessione revocata (cambio impronta password) viene rifiutata immediatamente", async (t) => {
  const prima = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "segreto-sessione-a04";
  t.after(() => {
    if (prima === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prima;
  });

  const cookie = await createSessionCookieValue("impronta-vecchia");
  assert.notEqual(await readSessionExpiry(cookie, "impronta-vecchia"), null);
  assert.equal(await readSessionExpiry(cookie, "impronta-nuova-revocata"), null);
});

test("A04 · uscita/cambio profilo svuota cache e chiavi utente da localStorage e sessionStorage", async (t) => {
  const root = new URL("../", import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());

  const { pulisciMemoriaUscita } = await import("../lib/fetchCache.js?a04=" + Date.now());

  function fakeStorage(init = {}) {
    const m = new Map(Object.entries(init));
    return {
      get length() { return m.size; },
      key(i) { return [...m.keys()][i] ?? null; },
      getItem(k) { return m.has(k) ? m.get(k) : null; },
      setItem(k, v) { m.set(k, String(v)); },
      removeItem(k) { m.delete(k); },
      clear() { m.clear(); },
      keys() { return [...m.keys()]; },
    };
  }

  const ls = fakeStorage({
    "jarvis:swr:/api/profile?light=1": '{"data":{"name":"Utente A"}}',
    "jarvis:bozza-orari": "Fisica ore 9",
    "jarvis:piano-filtro": "Fisica",
    "jarvis:casa-arredo": "[1,2]",
    "jarvis:iniziativa": '{"silenzio":true}',
    "altra-app": "resta",
  });
  const ss = fakeStorage({ "jarvis:tmp": "dato temporaneo" });

  pulisciMemoriaUscita(ls, ss);

  assert.deepEqual(ls.keys(), ["altra-app"]);
  assert.deepEqual(ss.keys(), []);
});
