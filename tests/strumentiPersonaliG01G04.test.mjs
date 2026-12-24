// Mark XVII (G01–G04): pannelli in sola lettura, fonti revocate, blocco cambio contesto e versionamento.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  componiPannelloPersonale,
  eseguiPassoProcedura,
  creaArchivioVersioniPannello,
} from "../lib/strumentiPersonali.js";

test("G01/G02: compone pannello in sola lettura, blocca scritture e nasconde dati su fonti mancanti/revocate", () => {
  const p = componiPannelloPersonale({
    titolo: "Studio di oggi",
    blocchi: [
      { tipo: "prossime_lezioni", origine: "universita", dati: [{ materia: "Fisica" }] },
      { tipo: "ripassi_aperti", origine: "ripasso", dati: [{ domanda: "Pendolo?" }] },
      { tipo: "agenda_oggi", origine: "google_cal", dati: [{ titolo: "Vecchio evento" }] },
      { tipo: "elimina_tutto", origine: "sistema" },
      { tipo: "task_aperti", origine: "task", scrittura: true },
    ],
    statoFonti: {
      universita: { stato: "ok", aggiornato: "2026-12-24T10:00:00Z" },
      ripasso: { stato: "mancante" },
      google_cal: { stato: "revocata" },
    },
  });

  assert.equal(p.solaLettura, true);
  assert.equal(p.blocchi.length, 3);
  assert.equal(p.rifiutati.length, 2);
  assert.equal(p.blocchi[0].dati.length, 1);
  assert.equal(p.blocchi[1].dati, null, "fonte mancante deve nascondere il dato precedente");
  assert.match(p.blocchi[1].avvisoRipristino, /non disponibile/i);
  assert.equal(p.blocchi[2].dati, null, "fonte revocata deve nascondere il dato precedente");
  assert.match(p.blocchi[2].avvisoRipristino, /revocato/i);
});

test("G03/G04: procedura a 3 passi si ferma al cambio contesto e il pannello torna alla versione precedente", () => {
  const proc = {
    contestoAtteso: { finestra: "universita", destinazione: "jarvis", profilo: "default" },
    passi: [{ id: "selezione" }, { id: "anteprima" }, { id: "conferma" }],
  };
  assert.equal(eseguiPassoProcedura(proc, { finestra: "universita", destinazione: "jarvis", profilo: "default" }, 0).ok, true);
  assert.equal(eseguiPassoProcedura(proc, { finestra: "universita", destinazione: "jarvis", profilo: "default" }, 2).richiedeConferma, true);
  const fermo = eseguiPassoProcedura(proc, { finestra: "soldi", destinazione: "jarvis", profilo: "default" }, 1);
  assert.equal(fermo.ok, false);
  assert.equal(fermo.fermato, true);

  const archivio = creaArchivioVersioniPannello({ titolo: "v1", blocchi: ["a"] });
  archivio.salva({ titolo: "v2", blocchi: ["a", "b"] });
  assert.equal(archivio.versioni(), 2);
  assert.equal(archivio.tornaAllaPrecedente(), true);
  assert.equal(archivio.corrente().titolo, "v1");
});
