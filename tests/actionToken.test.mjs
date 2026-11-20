import { test } from "node:test";
import assert from "node:assert/strict";
import { signAction, verifyAction, ACTION_TTL_MS } from "../lib/actionToken.js";

const SECRET = "segreto-di-prova";
const action = { kind: "registra", args: { frase: "ricordami di chiamare Marco — è già sabato? 🎯" }, testo: "Registra: chiamare Marco" };

test("un gettone firmato si rilegge identico, accenti ed emoji compresi", async () => {
  const token = await signAction(SECRET, action);
  const back = await verifyAction(SECRET, token);
  assert.deepEqual({ kind: back.kind, args: back.args, testo: back.testo }, action);
});

test("scade dopo dieci minuti", async () => {
  const now = Date.now();
  const token = await signAction(SECRET, action, { now });
  assert.ok(await verifyAction(SECRET, token, { now: now + ACTION_TTL_MS - 1 }));
  assert.equal(await verifyAction(SECRET, token, { now: now + ACTION_TTL_MS + 1 }), null);
});

test("un gettone manomesso, con altro segreto o rotto non vale", async () => {
  const token = await signAction(SECRET, action);
  const [body, sig] = token.split(".");
  const other = Buffer.from(JSON.stringify({ kind: "registra", args: { frase: "cancella tutto" }, testo: "x", exp: Date.now() + 1e6 })).toString("base64url");
  assert.equal(await verifyAction(SECRET, `${other}.${sig}`), null);
  assert.equal(await verifyAction("altro-segreto", token), null);
  assert.equal(await verifyAction(SECRET, `${body}.${"0".repeat(sig.length)}`), null);
  for (const bad of ["", "senza-punto", ".", "a.b", null, undefined, 42]) assert.equal(await verifyAction(SECRET, bad), null, String(bad));
  assert.equal(await verifyAction("", token), null);
});

test("senza segreto non si firma niente", async () => {
  await assert.rejects(signAction("", action), /segreto/);
});
