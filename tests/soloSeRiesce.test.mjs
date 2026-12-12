// Un collegamento fallito una volta (rete giù un attimo) non deve restare fallito finché il server resta acceso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { soloSeRiesce } from "../lib/soloSeRiesce.js";

test("un errore o un risultato vuoto non vengono ricordati, un successo sì", async () => {
  const esiti = [() => { throw new Error("rete"); }, () => null, () => "calendario", () => "altro"];
  let i = 0;
  const leggi = soloSeRiesce(async () => esiti[i++]());
  await assert.rejects(leggi());
  assert.equal(await leggi(), null);
  assert.equal(await leggi(), "calendario");
  assert.equal(await leggi(), "calendario");
});
