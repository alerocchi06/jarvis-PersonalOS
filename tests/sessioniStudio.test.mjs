import { test } from "node:test";
import assert from "node:assert/strict";
import { anteprimaStudio } from "../lib/sessioniStudio.js";
import { toolConsentitoSicuro } from "../lib/mcpSicuro.js";

const prova = (eventi = [], uni = {}, ora = "2026-12-17T08:03:00Z") =>
  anteprimaStudio({ cal: { events: [], errors: [] }, propri: eventi, uni, adesso: Date.parse(ora) });

test("Studio: incrocia le lezioni, arrotonda e non rivela i titoli", () => {
  assert.ok(toolConsentitoSicuro("anteprima_studio"));
  const risultato = prova([{ title: "Privato", start: "2026-12-17T09:10Z", end: "2026-12-17T09:32Z" }],
    { schedule: [{ day: 4, subject: "Fisica", start: "09:00", end: "11:00" }] });
  assert.deepEqual(risultato.sessioni, [
    { data: "2026-12-17", giorno: "giovedì", dalle: "10:45", alle: "11:45" },
    { data: "2026-12-18", giorno: "venerdì", dalle: "11:00", alle: "12:00" },
  ]);
  assert.doesNotMatch(JSON.stringify(risultato), /Privato|Fisica/);
  assert.equal(prova().sessioni[0].dalle, "09:15");
});

test("Studio: settimana piena, evento lungo e domenica senza sconfinare", () => {
  assert.deepEqual(prova([{ start: "2026-12-16", end: "2026-12-21" }]).sessioni, []);
  assert.deepEqual(prova([{ start: "2026-12-20", allDay: true }], {}, "2026-12-20T08:00Z").sessioni, []);
  assert.equal(prova([], {}, "2026-12-20T16:30Z").sessioni.length, 1);
  assert.equal(prova([], {}, "2026-12-20T17:01Z").sessioni.length, 0);
  assert.deepEqual(prova([], {}, "2026-03-29T07:00Z").sessioni.map(s => s.dalle), ["09:00", "10:15"]);
});

test("Studio: un nuovo impegno esclude la prima proposta, anche senza fine", () => {
  const prima = prova().sessioni[0];
  const dopo = prova([{ start: "2026-12-17T08:15Z" }]);
  assert.ok(!dopo.sessioni.some(s => s.data === prima.data && s.dalle === prima.dalle));
  assert.equal(dopo.sessioni[0].dalle, "10:15");
});

test("Studio: dati incompleti non equivalgono a calendario libero", () => {
  assert.throws(() => anteprimaStudio({ cal: { errors: ["errore"], events: [] }, propri: [], adesso: Date.now() }));
  assert.throws(() => prova([{ start: "??" }]));
});
