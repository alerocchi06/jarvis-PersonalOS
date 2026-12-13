import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseUni, giorniA, quandoEsame, settimaneDiFuoco } from "../lib/uniFrase.js";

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

test("settimaneDiFuoco: rileva cluster di 2+ esami entro 7 giorni, ignora singoli/passati e gestisce cambio anno", () => {
  assert.deepEqual(settimaneDiFuoco([], "2026-12-13"), []);
  assert.deepEqual(settimaneDiFuoco([{ subject: "Analisi", date: "2026-12-20" }], "2026-12-13"), []);
  // 2 esami a 10 giorni di distanza: nessuna settimana di fuoco
  assert.deepEqual(
    settimaneDiFuoco([{ subject: "Analisi", date: "2026-12-20" }, { subject: "Fisica", date: "2026-12-30" }], "2026-12-13"),
    []
  );
  // 2 esami a cavallo d'anno (30 dic + 3 gen = 5 giorni) + esame passato ignorato + 2 esami a febbraio
  const r = settimaneDiFuoco([
    { subject: "Passato", date: "2026-12-01" },
    { subject: "Analisi 1", date: "2026-12-30" },
    { subject: "Fisica 1", date: "2027-01-03" },
    { subject: "Chimica", date: "2027-02-10" },
    { subject: "Informatica", date: "2027-02-10" },
  ], "2026-12-13");
  assert.equal(r.length, 2);
  assert.equal(r[0].dal, "2026-12-30");
  assert.equal(r[0].al, "2027-01-03");
  assert.equal(r[0].giorniArco, 5);
  assert.match(r[0].etichetta, /2 esami in 5 giorni: Analisi 1, Fisica 1/);
  assert.match(r[1].etichetta, /2 esami lo stesso giorno: Chimica, Informatica/);
});
