// Mark XIX (I01–I04): intersezione disponibilità tra 3 profili senza esporre dati privati, revoca e chiusura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { creaSpazioCollaborazione } from "../lib/collaborazioneProfili.js";

test("I01/I02: calcola solo le disponibilità comuni fra 3 profili senza esporre titoli, note o contatti", () => {
  const adesso = Date.parse("2026-12-24T08:00:00Z");
  const scadenza = adesso + 3600_000;
  const spazio = creaSpazioCollaborazione({
    profiliIniziali: [
      {
        profiloId: "jarvis",
        consenso: { attivo: true, revocato: false, scadenzaMs: scadenza },
        fasceLibere: [{ inizio: "2026-12-24T14:00:00Z", fine: "2026-12-24T18:00:00Z", titoloPrivato: "Visita medica", note: "Segreto" }],
      },
      {
        profiloId: "profilo2",
        consenso: { attivo: true, revocato: false, scadenzaMs: scadenza },
        fasceLibere: [{ inizio: "2026-12-24T15:00:00Z", fine: "2026-12-24T17:00:00Z", contatto: "Mario" }],
      },
      {
        profiloId: "profilo3",
        consenso: { attivo: true, revocato: false, scadenzaMs: scadenza },
        fasceLibere: [{ inizio: "2026-12-24T15:30:00Z", fine: "2026-12-24T19:00:00Z" }],
      },
    ],
  });

  const res = spazio.calcola(adesso);
  assert.equal(res.ok, true);
  assert.equal(res.fasceComuni.length, 1);
  assert.deepEqual(res.fasceComuni[0], {
    inizio: "2026-12-24T15:30:00.000Z",
    fine: "2026-12-24T17:00:00.000Z",
  });
  // La risposta tecnica non deve contenere alcun campo privato
  const serializzato = JSON.stringify(res);
  assert.doesNotMatch(serializzato, /Visita medica|Segreto|Mario|titoloPrivato/);
});

test("I03/I04: revoca immediata esclude il profilo, scadenza blocca e chiusura svuota ogni residuo", () => {
  const adesso = Date.parse("2026-12-24T08:00:00Z");
  const spazio = creaSpazioCollaborazione({
    profiliIniziali: [
      { profiloId: "jarvis", consenso: { attivo: true, revocato: false, scadenzaMs: adesso + 60_000 }, fasceLibere: [{ inizio: "2026-12-24T10:00:00Z", fine: "2026-12-24T12:00:00Z" }] },
      { profiloId: "profilo2", consenso: { attivo: true, revocato: false, scadenzaMs: adesso + 60_000 }, fasceLibere: [{ inizio: "2026-12-24T10:00:00Z", fine: "2026-12-24T12:00:00Z" }] },
    ],
  });

  assert.equal(spazio.calcola(adesso).ok, true);
  assert.equal(spazio.calcola(adesso + 61_000).ok, false, "dopo la scadenza il consenso non vale più");

  spazio.revoca("profilo2");
  const dopoRevoca = spazio.calcola(adesso);
  assert.equal(dopoRevoca.ok, false);
  assert.equal(dopoRevoca.motivo, "consensi_insufficienti");

  spazio.chiudi();
  assert.equal(spazio.isChiuso(), true);
  assert.equal(spazio.residui(), 0);
  assert.equal(spazio.calcola(adesso).motivo, "spazio_chiuso");
});
