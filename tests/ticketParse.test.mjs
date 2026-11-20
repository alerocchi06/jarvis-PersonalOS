import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiRispostaBiglietto } from "../lib/ticketParse.js";

test("un biglietto valido: nome, data, ora e luogo", () => {
  const r = leggiRispostaBiglietto('Ecco: {"isTicket": true, "eventName": " Volo Milano–Londra ", "eventDate": "2026-12-05", "eventTime": "07:15", "venue": "Londra"}');
  assert.equal(r.ok, true);
  assert.deepEqual(r.evento, { eventName: "Volo Milano–Londra", eventDate: "2026-12-05", eventTime: "07:15", venue: "Londra" });
});

test("'non è un biglietto' è una risposta valida: niente ripiego su Anthropic", () => {
  const r = leggiRispostaBiglietto('{"isTicket": false, "eventName": null, "eventDate": null}');
  assert.deepEqual(r, { ok: true, evento: null });
});

test("risposta sbagliata → ok:false, così si ripiega sul modello forte", () => {
  assert.equal(leggiRispostaBiglietto("non so").ok, false);
  assert.equal(leggiRispostaBiglietto("").ok, false);
  assert.equal(leggiRispostaBiglietto('{"isTicket": "sì"}').ok, false);
  assert.equal(leggiRispostaBiglietto('{"isTicket": true, "eventName": "Concerto", "eventDate": null}').ok, false);   // senza data non ci si fida
  assert.equal(leggiRispostaBiglietto('{"isTicket": true, "eventName": "", "eventDate": "2026-12-05"}').ok, false);
  assert.equal(leggiRispostaBiglietto('{"isTicket": true, "eventName": "Concerto", "eventDate": "5 dicembre"}').ok, false);
});

test("ora e luogo non validi diventano null senza far fallire il biglietto", () => {
  const r = leggiRispostaBiglietto('{"isTicket": true, "eventName": "Partita", "eventDate": "2026-12-05", "eventTime": "sera", "venue": ""}');
  assert.equal(r.ok, true);
  assert.equal(r.evento.eventTime, null);
  assert.equal(r.evento.venue, null);
});
