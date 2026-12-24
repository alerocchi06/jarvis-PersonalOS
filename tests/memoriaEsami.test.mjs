import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { memoriaEsami } from "../mac-companion/memoriaEsami.mjs";
import { quadroEsami } from "../mac-companion/jarvis-docs.mjs";

test("Correzione esplicita: resiste al riavvio, prevale nel quadro e si può ritirare", t => {
  const dir = mkdtempSync(join(tmpdir(), "voti-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = memoriaEsami(dir);
  const doc = [{nome:"Piano.xlsx", testo:"--- Foglio: Primo ---\n[Riga 2] A2: Esame | B2: Voto\n[Riga 3] A3: Fisica | B3: —\n[Riga 4] A4: Fisica II | B4: 29"}];
  assert.match(a.rispondi("Correggi il voto di Fisica: 31"), /Nessuna modifica/);
  assert.match(a.rispondi("Correggi il voto di Fisica: 28?"), /Nessuna modifica/);
  assert.equal(a.leggi().size, 0);
  assert.match(a.rispondi("Correggi il voto di Fisica: 28"), /salvata/);
  const b = memoriaEsami(dir);
  assert.match(b.rispondi("Che voto ho preso in FISICA?"), /28/);
  const quadro = quadroEsami(doc,b.leggi());
  assert.match(quadro,/Fisica — superato.*28.*correzione.*voto assente.*Piano.xlsx.*Primo.*riga 3/);
  assert.match(quadro,/Fisica II — superato — 29/);
  b.rispondi("Correggi il voto di Fisica: da sostenere");
  assert.match(quadroEsami(doc,b.leggi()), /Fisica — da sostenere/);
  b.rispondi("Dimentica il voto di Fisica");
  assert.match(quadroEsami(doc,b.leggi()), /Fisica — da chiarire/);
});
