import { test } from "node:test";
import assert from "node:assert/strict";
import { insertOnlyNew, syncRows } from "../lib/storeParts/sync.js";

// Un finto Supabase che si limita a ricordare cosa gli è stato chiesto.
// È qui che si controlla la regola scritta in CLAUDE.md: chi modifica
// qualcosa tocca SOLO le sue righe, mai quelle di una scrittura concorrente.
function fakeSupabase({ failOn } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      const op = { table };
      const chain = {
        insert(rows) { op.kind = "insert"; op.rows = rows; calls.push(op); return result(); },
        upsert(rows) { op.kind = "upsert"; op.rows = rows; calls.push(op); return result(); },
        delete() { op.kind = "delete"; calls.push(op); return chain; },
        eq(col, val) { op.eq = [col, val]; return chain; },
        in(col, vals) { op.in = [col, vals]; return result(); },
      };
      const result = () => ({ then: (ok) => Promise.resolve({ error: failOn === op.kind ? { message: "boom" } : null }).then(ok) });
      return chain;
    },
  };
}

const toRow = (r) => ({ id: r.id, v: r.v });

test("insertOnlyNew inserisce solo le righe con id nuovo", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  const next = [...prev, { id: "c", v: 3 }];
  await insertOnlyNew(db, "captures", prev, next, toRow);
  assert.equal(db.calls.length, 1);
  assert.deepEqual(db.calls[0].rows, [{ id: "c", v: 3 }]);
});

test("insertOnlyNew non scrive niente se non c'è niente di nuovo", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }];
  await insertOnlyNew(db, "captures", prev, [...prev], toRow);
  assert.equal(db.calls.length, 0);
});

test("syncRows non sfiora le righe che nessuno ha toccato", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }, { id: "b", v: 2 }, { id: "c", v: 3 }];
  const next = prev.map((r) => (r.id === "b" ? { ...r, v: 20 } : r));
  await syncRows(db, "tasks", prev, next, toRow);
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].kind, "upsert");
  assert.deepEqual(db.calls[0].rows, [{ id: "b", v: 20 }]);
});

test("due scritture concorrenti su righe diverse non si cancellano a vicenda", async () => {
  // Stesso stato letto da due chiamate: A cambia la riga a, B la riga b.
  const base = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  const dbA = fakeSupabase();
  const dbB = fakeSupabase();
  await syncRows(dbA, "tasks", base, base.map((r) => (r.id === "a" ? { ...r, v: 10 } : r)), toRow);
  await syncRows(dbB, "tasks", base, base.map((r) => (r.id === "b" ? { ...r, v: 20 } : r)), toRow);
  assert.deepEqual(dbA.calls.flatMap((c) => c.rows), [{ id: "a", v: 10 }]);
  assert.deepEqual(dbB.calls.flatMap((c) => c.rows), [{ id: "b", v: 20 }]);
});

test("una riga sparita dallo stato viene cancellata, solo per quell'utente", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  await syncRows(db, "debts", prev, [prev[0]], toRow);
  assert.equal(db.calls.length, 1);
  const del = db.calls[0];
  assert.equal(del.kind, "delete");
  assert.deepEqual(del.in, ["id", ["b"]]);
  assert.equal(del.eq[0], "user_id");
});

test("aggiunta e rimozione insieme: un upsert e una delete", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }, { id: "b", v: 2 }];
  const next = [prev[0], { id: "c", v: 3 }];
  await syncRows(db, "expenses", prev, next, toRow);
  assert.deepEqual(db.calls.map((c) => c.kind).sort(), ["delete", "upsert"]);
});

test("nessuna modifica, nessuna chiamata", async () => {
  const db = fakeSupabase();
  const prev = [{ id: "a", v: 1 }];
  await syncRows(db, "tasks", prev, prev, toRow);
  assert.equal(db.calls.length, 0);
});

test("un errore del database non viene ingoiato", async () => {
  const prev = [{ id: "a", v: 1 }];
  await assert.rejects(syncRows(fakeSupabase({ failOn: "upsert" }), "tasks", prev, [{ id: "a", v: 2 }], toRow), /scrittura fallita su tasks/);
  await assert.rejects(syncRows(fakeSupabase({ failOn: "delete" }), "tasks", prev, [], toRow), /cancellazione fallita su tasks/);
  await assert.rejects(insertOnlyNew(fakeSupabase({ failOn: "insert" }), "captures", [], [{ id: "x" }], toRow), /scrittura fallita su captures/);
});
