import { test } from "node:test";
import assert from "node:assert/strict";
import { oreDiSonno } from "../lib/sonno.js";

test("una notte vera: le fasi si sovrappongono al letto e ogni minuto conta una volta sola", () => {
  const testo = [
    "2026-11-09T23:00:00+01:00|2026-11-10T07:00:00+01:00|In Bed",          // a letto 8 h: NON è sonno
    "2026-11-09T23:30:00+01:00|2026-11-10T01:30:00+01:00|Core",
    "2026-11-10T01:00:00+01:00|2026-11-10T02:30:00+01:00|Deep",            // si sovrappone al Core per 30 minuti
    "2026-11-10T02:30:00+01:00|2026-11-10T06:30:00+01:00|REM",
    "2026-11-10T04:00:00+01:00|2026-11-10T04:10:00+01:00|Awake",           // sveglio: non è sonno
  ].join("\n");
  const r = oreDiSonno(testo);
  assert.equal(r.minuti, 420, "dalle 23:30 alle 06:30 senza buchi = 7 ore");
  assert.equal(r.ore, 7);
  assert.equal(r.campioni, 3);
  assert.equal(r.scartati, 2);
});

test("i buchi tra i campioni non contano", () => {
  const r = oreDiSonno("2026-11-10T00:00:00Z|2026-11-10T03:00:00Z|Core;2026-11-10T04:00:00Z|2026-11-10T06:30:00Z|REM");
  assert.equal(r.minuti, 330);
  assert.equal(r.ore, 5.5);
});

test("accetta i separatori ~ e a capo, e una lista di oggetti", () => {
  assert.equal(oreDiSonno("2026-11-10 00:00|2026-11-10 01:00|Core~2026-11-10 01:00|2026-11-10 02:00|Core").minuti, 120);
  assert.equal(oreDiSonno([{ start: "2026-11-10T00:00:00Z", end: "2026-11-10T01:30:00Z" }]).minuti, 90);
});

test("a letto/sveglio in italiano non sono sonno; senza fase vale come sonno", () => {
  assert.equal(oreDiSonno("2026-11-10T00:00:00Z|2026-11-10T08:00:00Z|A letto").errore?.includes("nessun campione"), true);
  assert.equal(oreDiSonno("2026-11-10T00:00:00Z|2026-11-10T01:00:00Z").minuti, 60);
});

test("errori chiari: niente dati, date illeggibili, troppe ore, troppi campioni", () => {
  assert.ok(oreDiSonno("").errore);
  assert.ok(oreDiSonno(42).errore);
  assert.ok(oreDiSonno("boh|boh|Core").errore);
  assert.ok(oreDiSonno("2026-11-10T08:00:00Z|2026-11-10T07:00:00Z|Core").errore, "la fine prima dell'inizio");
  assert.match(oreDiSonno("2026-11-09T00:00:00Z|2026-11-10T00:00:00Z|Core").errore, /16 ore/);
  assert.match(oreDiSonno(Array.from({ length: 401 }, () => ({ start: "2026-11-10T00:00:00Z", end: "2026-11-10T00:01:00Z" }))).errore, /troppi/);
});

import { oreDaDurate } from "../lib/sonno.js";
test("le durate come le manda la Scorciatoia (mm:ss e h:mm:ss, una per riga) si sommano", () => {
  // i valori veri arrivati dalla scorciatoia dell'utente l'11 nov 2026 (rifiutati come "non è un numero valido")
  const vero = "10:32\n59:15\n27:37\n1:30\n1:00\n46:12\n30\n26:06\n27:37\n1:33:24\n16:04\n2:30\n1:30\n58:15\n1:00\n2:30\n8:32\n30\n10:02";
  const r = oreDaDurate(vero);
  assert.equal(r.campioni, 19);
  assert.equal(r.minuti, 395);
  assert.equal(r.ore, 6.58);
  assert.equal(oreDaDurate("1:30:00").ore, 1.5);
  assert.equal(oreDaDurate("90").minuti, 2, "90 secondi, arrotondati a 2 minuti");
  assert.equal(oreDaDurate("10:00;20:00~30:00").minuti, 60);
});

test("durate illeggibili: righe scartate o errore chiaro", () => {
  const r = oreDaDurate("30:00\nboh\n1:2:3:4\n-5:00");
  assert.equal(r.minuti, 30);
  assert.equal(r.scartati, 3);
  assert.ok(oreDaDurate("boh").errore);
  assert.ok(oreDaDurate("").errore);
  assert.ok(oreDaDurate(7).errore);
  assert.match(oreDaDurate("20:00:00").errore, /16 ore/);
});

test("conta solo la notte principale: un pisolino lontano resta fuori", () => {
  const testo = [
    "2026-11-11T01:00:00+01:00|2026-11-11T05:00:00+01:00|Core",
    "2026-11-11T05:00:00+01:00|2026-11-11T07:00:00+01:00|REM",
    "2026-11-11T08:00:00+01:00|2026-11-11T10:00:00+01:00|Core",   // 1 ora dopo: ancora la stessa notte (un risveglio)
    "2026-11-11T15:00:00+01:00|2026-11-11T15:40:00+01:00|Core",   // pisolino del pomeriggio
  ].join("\n");
  const r = oreDiSonno(testo);
  assert.equal(r.sessioni, 2);
  assert.equal(r.minuti, 480, "dall'una alle 10 con un'ora di pausa: 4 h + 2 h + 2 h dormite");
  assert.equal(r.pisolini, 40);
});

test("una pausa lunga spezza la notte: vince la sessione più lunga", () => {
  const r = oreDiSonno("2026-11-11T00:00:00Z|2026-11-11T02:00:00Z|Core;2026-11-11T05:00:00Z|2026-11-11T11:00:00Z|Core");
  assert.equal(r.minuti, 360);
  assert.equal(r.pisolini, 120);
});
