import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validaCreaEvento,
  validaSpostaEvento,
  descriviAzioneCalendario,
} from "../lib/azioniCalendario.js";

test("validaCreaEvento trasforma data e ora italiane in ISO UTC esatti e rifiuta input non validi", () => {
  const r = validaCreaEvento({ titolo: "Dentista", data: "2026-12-17", ora: "16:00", durata_min: 90 });
  assert.equal(r.errore, undefined);
  assert.equal(r.titolo, "Dentista");
  // dicembre è CET (UTC+1): 16:00 a Roma = 15:00 UTC
  assert.equal(r.start, "2026-12-17T15:00:00.000Z");
  assert.equal(r.end, "2026-12-17T16:30:00.000Z");

  assert.ok(validaCreaEvento({ titolo: "", data: "2026-12-17", ora: "16:00" }).errore);
  assert.ok(validaCreaEvento({ titolo: "Dentista", data: "giovedì", ora: "16:00" }).errore);
  assert.ok(validaCreaEvento({ titolo: "Dentista", data: "2026-12-17", ora: "25:00" }).errore);
});

test("validaSpostaEvento mantiene la durata originale quando non ne viene indicata una nuova", () => {
  const r = validaSpostaEvento({
    titolo: "Dentista",
    data: "2026-12-18",
    ora: "18:00",
    durataOriginaleMs: 45 * 60 * 1000,
  });
  assert.equal(r.errore, undefined);
  assert.equal(r.start, "2026-12-18T17:00:00.000Z");
  assert.equal(r.end, "2026-12-18T17:45:00.000Z");
});

test("descriviAzioneCalendario formatta crea, sposta e cancella in italiano chiaro (ora di Roma)", () => {
  const crea = descriviAzioneCalendario({
    azione: "crea",
    titolo: "Dentista",
    start: "2026-12-17T15:00:00.000Z",
    end: "2026-12-17T16:00:00.000Z",
  });
  assert.match(crea, /^Crea su calendario: Dentista/);
  assert.match(crea, /16:00/);
  assert.match(crea, /17:00/);

  const sposta = descriviAzioneCalendario({
    azione: "sposta",
    titolo: "Dentista",
    start: "2026-12-18T17:00:00.000Z",
    end: "2026-12-18T18:00:00.000Z",
  });
  assert.match(sposta, /^Sposta evento: Dentista →/);
  assert.match(sposta, /18:00/);

  const cancella = descriviAzioneCalendario({
    azione: "cancella",
    titolo: "Dentista",
    start: "2026-12-17T15:00:00.000Z",
  });
  assert.match(cancella, /^Cancella evento: Dentista/);
  assert.match(cancella, /16:00/);
});
