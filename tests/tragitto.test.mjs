import { test } from "node:test";
import assert from "node:assert/strict";
import { luogoDi, coppieDaControllare, esitoTragitto } from "../lib/tragitto.js";

test("il luogo: dal campo location o dal titolo; niente aule né riunioni online", () => {
  assert.equal(luogoDi({ title: "Cena", location: "Via Roma 10, Milano" }), "Via Roma 10, Milano");
  assert.equal(luogoDi({ title: "Revisione · Università di Milano" }), "Università di Milano");
  assert.equal(luogoDi({ title: "Concerto Artista Esempio — Stadio Olimpico" }), "Stadio Olimpico");
  assert.equal(luogoDi({ title: "Analisi1", location: "aula 5S" }), null);
  assert.equal(luogoDi({ title: "Call", location: "https://meet.google.com/abc" }), null);
  assert.equal(luogoDi({ title: "Senza luogo" }), null);
});

test("le coppie consecutive in posti diversi, con i minuti liberi in mezzo", () => {
  const eventi = [
    { title: "Lezione", start: "2026-12-04T08:00:00.000Z", end: "2026-12-04T10:00:00.000Z", location: "Università di Milano" },
    { title: "Telefonata", start: "2026-12-04T10:05:00.000Z", end: "2026-12-04T10:15:00.000Z" },   // senza luogo: non conta
    { title: "Pranzo · Piazza Castello, Milano", start: "2026-12-04T10:30:00.000Z", end: "2026-12-04T11:30:00.000Z" },
    { title: "Tutto il giorno", start: "2026-12-04T00:00:00.000Z", allDay: true, location: "Roma" },
    { title: "Caffè · piazza castello milano", start: "2026-12-04T12:00:00.000Z", end: "2026-12-04T12:30:00.000Z" },   // stesso posto
    { title: "Sovrapposto · Centrale, Milano", start: "2026-12-04T12:15:00.000Z", end: "2026-12-04T13:00:00.000Z" },   // si sovrappone: niente
    { title: "Sera · Crocetta, Milano", start: "2026-12-04T19:00:00.000Z" },   // 6 ore dopo: niente
  ];
  const c = coppieDaControllare(eventi);
  assert.deepEqual(c.map((x) => [x.da, x.a, x.minuti]), [["Università di Milano", "Piazza Castello, Milano", 30]]);
});

test("l'esito: stretto se nemmeno il mezzo più veloce ci sta", () => {
  assert.deepEqual(esitoTragitto({ piedi: 35, auto: 12 }, 30), { testo: "35 min a piedi · 12 in auto", stretto: false });
  assert.deepEqual(esitoTragitto({ piedi: 50, auto: 25 }, 10), { testo: "50 min a piedi · 25 in auto — hai solo 10 min", stretto: true });
  assert.equal(esitoTragitto({}, 10), null);
  assert.equal(esitoTragitto({ piedi: 9012, auto: 428 }, 30), null, "fra due città non è un tragitto fra impegni");
});
