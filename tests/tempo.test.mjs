// "Quanto manca" a un impegno: stesso giorno in minuti e ore, poi "domani" e "tra N giorni" a giorni di calendario.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fra } from "../lib/tempo.js";

const adesso = Date.parse("2026-11-11T00:20:00+01:00");   // mercoledì 11 novembre, 00:20 (Roma)
const oggi = "2026-11-11";
const f = (iso) => fra(iso, { adesso, oggi });

test("stesso giorno: minuti e ore; già iniziato: adesso", () => {
  assert.equal(f("2026-11-11T00:50:00+01:00"), "tra 30 min");
  assert.equal(f("2026-11-11T08:30:00+01:00"), "tra 8 h");
  assert.equal(f("2026-11-11T00:00:00+01:00"), "adesso");
});

test("il giorno dopo è 'domani', anche se mancano meno di 24 ore o più di 24", () => {
  assert.equal(f("2026-11-12T10:30:00+01:00"), "domani");
  assert.equal(f("2026-11-12T00:10:00+01:00"), "domani");
  assert.equal(f("2026-11-12T23:59:00+01:00"), "domani");
});

test("più avanti: giorni di calendario", () => {
  assert.equal(f("2026-11-13T09:00:00+01:00"), "tra 2 giorni");
  assert.equal(f("2026-11-20T01:30:00+01:00"), "tra 9 giorni");
});
