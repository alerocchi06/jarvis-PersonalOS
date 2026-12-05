import { test } from "node:test";
import assert from "node:assert/strict";
import { cosaPortare } from "../lib/miseEnPlace.js";

test("una lezione chiede il materiale della sua materia, un esame anche il documento", () => {
  const r = cosaPortare([
    { title: "Esame di Fisica 1 · aula 1P", start: "2026-12-10T08:00:00Z" },
    { title: "Lezione di Analisi 1", start: "2026-12-10T07:00:00Z" },
  ]);
  assert.deepEqual(r.map((x) => x.tipo), ["lezione", "esame"], "nell'ordine della giornata");
  assert.equal(r[0].cose[0].testo, "materiale di Analisi 1");
  assert.ok(r[1].cose.some((c) => c.testo === "documento d'identità"));
  assert.equal(r[1].cose[0].testo, "materiale di Fisica 1");
});

test("palestra, partita con il biglietto allegato, visita medica; gli impegni senza regola non compaiono", () => {
  const r = cosaPortare([
    { title: "Palestra", start: "2026-12-10T17:00:00Z" },
    { title: "Inter - Atalanta", location: "Stadio Olimpico", start: "2026-12-10T19:45:00Z", documentsCount: 1 },
    { title: "Dentista", start: "2026-12-10T09:00:00Z" },
    { title: "Cena con Marco", start: "2026-12-10T20:30:00Z" },
  ]);
  assert.deepEqual(r.map((x) => x.tipo), ["medico", "palestra", "evento"]);
  assert.ok(r[2].cose.some((c) => /biglietto \(è allegato all'impegno\)/.test(c.testo)));
  assert.ok(r[0].cose.some((c) => c.testo === "tessera sanitaria"));
});

test("gli id delle cose sono stabili (servono a ricordare la spunta)", () => {
  const e = [{ title: "Volo per Londra", start: "2026-12-10T06:00:00Z" }];
  assert.deepEqual(cosaPortare(e)[0].cose.map((c) => c.id), cosaPortare(e)[0].cose.map((c) => c.id));
  assert.equal(cosaPortare([]).length, 0);
});
