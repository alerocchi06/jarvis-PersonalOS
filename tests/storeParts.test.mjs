import { test } from "node:test";
import assert from "node:assert/strict";
import { claimNextMacCommand } from "../lib/storeParts/mac.js";
import { saveBankConnection } from "../lib/storeParts/banca.js";

function fakeMacDb(rows, { failClaimIds = new Set() } = {}) {
  const ops = [];
  return {
    ops,
    from(table) {
      return {
        select() {
          return {
            eq() { return this; },
            order() { return this; },
            limit: async () => ({ data: rows, error: null }),
          };
        },
        update(patch) {
          const op = { table, kind: "update", patch, filters: {} };
          const chain = {
            eq(col, val) { op.filters[col] = val; return chain; },
            in(col, vals) {
              op.filters[col] = vals;
              ops.push(op);
              return Promise.resolve({ error: null });
            },
            select() {
              ops.push(op);
              const claimed = failClaimIds.has(op.filters.id) ? [] : [{ id: op.filters.id }];
              return Promise.resolve({ data: claimed, error: null });
            },
          };
          return chain;
        },
      };
    },
  };
}

function fakeBankDb({ insertError = null, deleteError = null } = {}) {
  const ops = [];
  return {
    ops,
    from(table) {
      return {
        insert(row) {
          ops.push({ table, kind: "insert", row });
          return Promise.resolve({ error: insertError });
        },
        delete() {
          const op = { table, kind: "delete", filters: {} };
          const chain = {
            eq(col, val) { op.filters[col] = val; return chain; },
            neq(col, val) {
              op.filters[`neq:${col}`] = val;
              ops.push(op);
              return Promise.resolve({ error: deleteError });
            },
          };
          return chain;
        },
      };
    },
  };
}

test("claimNextMacCommand: scarta in blocco gli scaduti e prende subito il primo valido con filtro user_id", async () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");
  const rows = [
    { id: "old-1", comando: "apri", argomento: "a", created_at: "2026-12-15T11:50:00.000Z" },
    { id: "old-2", comando: "apri", argomento: "b", created_at: "2026-12-15T11:55:00.000Z" },
    { id: "fresh-1", comando: "apri", argomento: "c", created_at: "2026-12-15T11:59:30.000Z" },
  ];
  const db = fakeMacDb(rows);
  const res = await claimNextMacCommand({ supabase: db, now });
  assert.deepEqual(res, { id: "fresh-1", comando: "apri", argomento: "c" });
  assert.equal(db.ops.length, 2);
  assert.equal(db.ops[0].patch.stato, "scaduto");
  assert.deepEqual(db.ops[0].filters.id, ["old-1", "old-2"]);
  assert.ok("user_id" in db.ops[0].filters);
  assert.equal(db.ops[1].patch.stato, "in_corso");
  assert.equal(db.ops[1].filters.id, "fresh-1");
  assert.ok("user_id" in db.ops[1].filters);
});

test("claimNextMacCommand: mausbot ha scadenza 24h e se il primo è già preso passa al successivo", async () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");
  const rows = [
    { id: "bot-1", comando: "mausbot", argomento: "x", created_at: "2026-12-15T06:00:00.000Z" },
    { id: "bot-2", comando: "mausbot", argomento: "y", created_at: "2026-12-15T07:00:00.000Z" },
  ];
  const db = fakeMacDb(rows, { failClaimIds: new Set(["bot-1"]) });
  const res = await claimNextMacCommand({ supabase: db, now });
  assert.deepEqual(res, { id: "bot-2", comando: "mausbot", argomento: "y" });
});

test("claimNextMacCommand: coda vuota o solo scaduti restituisce null", async () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");
  assert.equal(await claimNextMacCommand({ supabase: fakeMacDb([]), now }), null);
  const dbOnlyOld = fakeMacDb([{ id: "old", comando: "apri", argomento: "a", created_at: "2026-12-15T10:00:00.000Z" }]);
  assert.equal(await claimNextMacCommand({ supabase: dbOnlyOld, now }), null);
  assert.equal(dbOnlyOld.ops[0].patch.stato, "scaduto");
});

test("saveBankConnection: inserisce prima la nuova connessione e poi cancella le vecchie", async () => {
  const db = fakeBankDb();
  const saved = await saveBankConnection(
    { sessionId: "s1", aspspName: "Intesa", aspspCountry: "IT", accounts: [{ uid: "a" }], validUntil: "2027-01-01" },
    { supabase: db }
  );
  assert.equal(db.ops.length, 2);
  assert.equal(db.ops[0].kind, "insert");
  assert.equal(db.ops[1].kind, "delete");
  assert.equal(db.ops[1].filters["neq:id"], saved.id);
  assert.ok("user_id" in db.ops[1].filters);
});

test("saveBankConnection: se l'inserimento fallisce, la vecchia connessione non viene cancellata", async () => {
  const db = fakeBankDb({ insertError: { message: "errore db" } });
  await assert.rejects(
    saveBankConnection({ sessionId: "s1", aspspName: "Intesa", aspspCountry: "IT", accounts: [] }, { supabase: db }),
    /scrittura fallita su bank_connections/
  );
  assert.equal(db.ops.length, 1);
  assert.equal(db.ops[0].kind, "insert");
});

test("saveBankConnection: un errore nella pulizia della vecchia connessione non annulla il salvataggio", async () => {
  const db = fakeBankDb({ deleteError: { message: "timeout" } });
  const saved = await saveBankConnection(
    { sessionId: "s2", aspspName: "Fineco", aspspCountry: "IT", accounts: [] },
    { supabase: db }
  );
  assert.equal(saved.sessionId, "s2");
  assert.equal(db.ops.length, 2);
});
