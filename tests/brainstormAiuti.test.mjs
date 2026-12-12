import { test } from "node:test";
import assert from "node:assert/strict";
import { dividiSpazio, fileInventati } from "../scripts/brainstorm-aiuti.mjs";

test("ogni file riceve la sua parte: un file grande non lascia fuori tutto", () => {
  const r = dividiSpazio([{ nome: "a.js", testo: "A".repeat(50000) }, { nome: "b.js", testo: "B".repeat(100) }, { nome: "c.js", testo: "C".repeat(50000) }], 9000);
  assert.ok(r.length <= 9400);
  assert.match(r, /--- a\.js ---/);
  assert.match(r, /--- c\.js ---/);
  assert.ok(r.includes("B".repeat(100)));
  assert.ok((r.match(/C/g) || []).length > 3000);   // lo spazio che b.js non usa va agli altri
  assert.match(r, /tagliato/);
});

test("i file citati che non esistono si riconoscono", () => {
  const veri = ["lib/capture.js", "components/CardSpese.js"];
  const testo = "Cambia lib/capture.js:20 e `CardSpese.js`; poi src/pages/api/saveEntry.ts e lib/memoria.js.";
  assert.deepEqual(fileInventati(testo, veri), ["src/pages/api/saveEntry.ts", "lib/memoria.js"]);
});

test("Next.js non è un file", () => {
  assert.deepEqual(fileInventati("Next.js e Node.js vanno bene", []), []);
});
