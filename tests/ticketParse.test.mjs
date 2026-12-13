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

test("email di conferma volo A/R: estrae e normalizza entrambe le tratte, scartando voci senza data", () => {
  const raw = JSON.stringify({
    isTicket: true,
    eventName: "Volo Milano–Catania",
    eventDate: "2026-12-20",
    eventTime: "15:00",
    venue: "Catania",
    voli: [
      { compagnia: "Wizz Air", numeroVolo: "W46123", origine: "Milano", destinazione: "Catania", aeroportoPartenza: "trn", aeroportoArrivo: "cta", data: "2026-12-20", ora: "15:00", terminal: "t1", postoSelezionato: false, codice: "ZX9K2P" },
      { numeroVolo: "W4 6124", origine: "Catania", destinazione: "Milano", aeroportoPartenza: "CTA", aeroportoArrivo: "TRN", data: "2026-12-27", ora: "19:30", posto: "12C", codice: "ZX9K2P" },
      { compagnia: "Wizz Air", data: "senza-data" },
    ],
  });
  const r = leggiRispostaBiglietto(raw);
  assert.equal(r.ok, true);
  assert.equal(r.evento.voli.length, 2);
  assert.equal(r.evento.voli[0].numeroVolo, "W4 6123");
  assert.equal(r.evento.voli[0].aeroportoPartenza, "TRN");
  assert.equal(r.evento.voli[0].terminal, "Terminal 1");
  assert.equal(r.evento.voli[0].postoSelezionato, false);
  assert.equal(r.evento.voli[1].compagnia, "Wizz Air"); // dedotta dal prefisso W4
  assert.equal(r.evento.voli[1].postoSelezionato, true); // dedotto dal posto 12C
});
