import { test } from "node:test";
import assert from "node:assert/strict";
import { queryUrgenti, soloNuove, SYSTEM_URGENTI, FINESTRA_MIN } from "../lib/mailUrgenti.js";

test("queryUrgenti: non lette, nella finestra, senza promozioni; 'after' in secondi", () => {
  const adesso = Date.UTC(2026, 10, 13, 12, 0, 0);
  const q = queryUrgenti(adesso);
  assert.ok(q.includes("in:inbox") && q.includes("is:unread"));
  assert.ok(q.includes("-category:promotions") && q.includes("-category:social") && q.includes("-category:forums"));
  const after = Number(q.match(/after:(\d+)/)[1]);
  assert.equal(after, Math.floor(adesso / 1000) - FINESTRA_MIN * 60);
  assert.ok(!/newer_than/.test(q));
});

test("soloNuove: toglie le mail già avvisate e quelle senza id", () => {
  const mails = [{ id: "a" }, { id: "b" }, { id: "c" }, {}, null];
  assert.deepEqual(soloNuove(mails, new Set(["b"])).map((m) => m.id), ["a", "c"]);
  assert.deepEqual(soloNuove(mails, ["a", "c"]).map((m) => m.id), ["b"]);
  assert.deepEqual(soloNuove([], new Set()), []);
});

test("la domanda dice 'nel dubbio non è urgente' e chiede il formato del riepilogo", () => {
  assert.ok(/nel dubbio non è urgente/i.test(SYSTEM_URGENTI));
  assert.ok(SYSTEM_URGENTI.includes('"importanti"'));
});
