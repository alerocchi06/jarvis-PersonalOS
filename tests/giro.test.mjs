import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inUnGiro, domandeDelGiro, nelGiro } from "../lib/giro.js";
import { LETTURE_INSIEME } from "../lib/lettureInsieme.js";

// un finto database: conta le richieste vere e risponde con l'indirizzo chiesto
function finto() {
  const chiamate = [];
  const leggi = async (input, init) => { chiamate.push(`${init?.method || "GET"} ${input}`); return new Response(JSON.stringify({ url: String(input), n: chiamate.length })); };
  return { chiamate, leggi };
}

test("dentro un giro la stessa lettura va al database una volta sola e ognuno riceve la sua copia leggibile", async () => {
  const db = finto();
  await inUnGiro(async () => {
    const [a, b, c] = await Promise.all([nelGiro("u1", {}, db.leggi), nelGiro("u1", {}, db.leggi), nelGiro("u2", {}, db.leggi)]);
    assert.deepEqual(await a.json(), await b.json());                 // stessa risposta, e tutte e due si leggono
    assert.equal((await c.json()).url, "u2");
    assert.equal(domandeDelGiro(), 2);
  });
  assert.deepEqual(db.chiamate, ["GET u1", "GET u2"]);
});

test("intestazioni diverse (una riga sola, conta le righe) sono domande diverse; le scritture non si condividono mai", async () => {
  const db = finto();
  await inUnGiro(async () => {
    await nelGiro("u1", { headers: { Accept: "application/vnd.pgrst.object+json" } }, db.leggi);
    await nelGiro("u1", {}, db.leggi);
    await nelGiro("u1", { method: "POST" }, db.leggi);
    await nelGiro("u1", { method: "POST" }, db.leggi);
  });
  assert.equal(db.chiamate.length, 4);
});

test("fuori da un giro niente si condivide; un errore non si ricorda (chi viene dopo riprova)", async () => {
  const db = finto();
  await nelGiro("u1", {}, db.leggi);
  await nelGiro("u1", {}, db.leggi);
  assert.equal(db.chiamate.length, 2);
  assert.equal(domandeDelGiro(), null);
  let prove = 0;
  const instabile = async () => { prove += 1; if (prove === 1) throw new Error("rete"); return new Response("{}"); };
  await inUnGiro(async () => {
    await assert.rejects(nelGiro("u3", {}, instabile));
    await nelGiro("u3", {}, instabile);
  });
  assert.equal(prove, 2);
});

test("una risposta HTTP di errore (es. 500) dentro un giro non viene ricordata in cache", async () => {
  let prove = 0;
  const instabile = async () => {
    prove += 1;
    if (prove === 1) return new Response("errore server", { status: 500 });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  await inUnGiro(async () => {
    const r1 = await nelGiro("u-err", {}, instabile);
    assert.equal(r1.status, 500);
    const r2 = await nelGiro("u-err", {}, instabile);
    assert.equal(r2.status, 200);
    assert.deepEqual(await r2.json(), { ok: true });
  });
  assert.equal(prove, 2);
});

test("ogni lettura del pacchetto ha la sua rotta con una GET (l'elenco è uno solo, telefono e server)", () => {
  for (const u of LETTURE_INSIEME) {
    const percorso = new URL(u, "http://x").pathname;
    const file = `app${percorso}/route.js`;
    assert.ok(fs.existsSync(file), file);
    assert.match(fs.readFileSync(file, "utf8"), /export (async )?function GET/, file);
    assert.match(fs.readFileSync("app/api/insieme/route.js", "utf8"), new RegExp(`"${u.replace(/[?]/g, "\\?")}":`), `${u} manca nella mappa di app/api/insieme/route.js`);
  }
});
