import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseUni, giorniA, quandoEsame } from "../lib/uniFrase.js";

const oggi = "2026-11-06";
test("giorni e testo", () => {
  assert.equal(giorniA("2026-11-18", oggi), 12);
  assert.equal(quandoEsame(0), "oggi");
  assert.equal(quandoEsame(1), "domani");
  assert.equal(quandoEsame(12), "tra 12 giorni");
});
test("prossimo esame e prossima lezione", () => {
  const esami = [{ subject: "Fisica", date: "2026-12-01" }, { subject: "Analisi", date: "2026-11-18" }, { subject: "Vecchio", date: "2026-10-01" }];
  const lez = [{ subject: "Algebra", start: "15:00", end: "17:00" }, { subject: "Analisi", start: "09:00", end: "11:00" }];
  assert.equal(fraseUni({ esami, oggi, lezioniOggi: lez, ora: "12:00", haOrario: true }), "Analisi: esame tra 12 giorni. Oggi la prossima lezione è Algebra alle 15:00.");
  assert.equal(fraseUni({ esami, oggi, lezioniOggi: lez, ora: "09:30", haOrario: true }), "Analisi: esame tra 12 giorni. Adesso hai Analisi.");
  assert.match(fraseUni({ esami, oggi, lezioniOggi: lez, ora: "18:00", haOrario: true }), /Oggi le lezioni sono finite\.$/);
});
test("senza lezioni, senza esami, senza orario", () => {
  assert.equal(fraseUni({ oggi, haOrario: true }), "Oggi non hai lezioni.");
  assert.equal(fraseUni({ oggi }), "Nessun esame in programma.");
});

import { lezioneDelGiorno } from "../lib/uniFrase.js";
test("la lezione che interessa adesso: in corso, prossima, finite, nessuna, senza orario", () => {
  const schedule = [
    { subject: "Chimica", day: 0, start: "14:30", end: "16:00", room: "aula 4" },
    { subject: "Analisi1", day: 0, start: "08:30", end: "11:30" },
    { subject: "Fisica", day: 2, start: "10:00", end: "12:00" },
  ];
  assert.equal(lezioneDelGiorno({ schedule, giorno: 0, ora: "09:00" }).lezione.subject, "Analisi1");
  assert.equal(lezioneDelGiorno({ schedule, giorno: 0, ora: "09:00" }).stato, "adesso");
  assert.deepEqual([lezioneDelGiorno({ schedule, giorno: 0, ora: "12:00" }).stato, lezioneDelGiorno({ schedule, giorno: 0, ora: "12:00" }).lezione.subject], ["prossima", "Chimica"]);
  assert.equal(lezioneDelGiorno({ schedule, giorno: 0, ora: "16:00" }).stato, "finite", "la fine esatta non è più in corso");
  assert.equal(lezioneDelGiorno({ schedule, giorno: 1, ora: "10:00" }).stato, "nessuna");
  assert.equal(lezioneDelGiorno({ schedule: [], giorno: 0, ora: "10:00" }), null);
  assert.equal(lezioneDelGiorno({}), null);
});
