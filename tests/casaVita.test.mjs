import { test } from "node:test";
import assert from "node:assert/strict";
import { vitaCasa, RARI } from "../lib/casaVita.js";

const oggi = "2026-12-06";

test("scatoloni quando i task si accumulano, libri per gli esami passati", () => {
  const tasks = Array.from({ length: 6 }, (_, i) => ({ fascia: i % 2 ? "oggi" : "in-ritardo" })).concat([{ fascia: "oggi", completedAt: "x" }, { fascia: "più-avanti" }]);
  const v = vitaCasa({ tasks, esami: [{ date: "2026-07-01" }, { date: "2026-09-10" }, { date: "2027-01-11" }], oggi });
  assert.equal(v.scatoloni, 3);
  assert.equal(v.libri, 2);
  assert.equal(vitaCasa({ tasks: tasks.slice(0, 3), oggi }).scatoloni, 0);
});

test("la bandiera il giorno della partita, la festa solo se la squadra ha vinto (in casa o fuori)", () => {
  const sport = (home, away, hs, as) => ({ team: { name: "Inter" }, next: null, last: { date: oggi, home, away, homeScore: hs, awayScore: as } });
  const vinta = vitaCasa({ sport: sport("Inter", "Atalanta", "2", "1"), oggi });
  assert.deepEqual([vinta.bandiera, vinta.festa], [true, true]);
  assert.equal(vitaCasa({ sport: sport("Milano", "Inter", "1", "2"), oggi }).festa, true);
  assert.equal(vitaCasa({ sport: sport("Inter", "Atalanta", "0", "1"), oggi }).festa, false);
  const prima = vitaCasa({ sport: { team: { name: "Inter" }, next: { date: oggi, home: "Inter", away: "Atalanta", homeScore: null, awayScore: null } }, oggi });
  assert.deepEqual([prima.bandiera, prima.festa], [true, false]);
  assert.equal(vitaCasa({ sport: { team: { name: "Inter" }, next: { date: "2026-12-13" } }, oggi }).bandiera, false);
});

test("gli ospiti: chi del registro compare negli impegni di oggi, parola intera", () => {
  const eventi = [
    { title: "Cena con Marco e Giulia", start: "2026-12-06T19:00:00.000Z" },
    { title: "Caffè con Anna", start: "2026-12-07T09:00:00.000Z" },
    { title: "Marcolini consegna", start: "2026-12-06T09:00:00.000Z" },
  ];
  assert.deepEqual(vitaCasa({ eventi, persone: ["Marco", "Giulia", "Anna", "Al"], oggi }).ospiti, ["Marco", "Giulia"]);
});

test("l'oggetto raro è sempre lo stesso per quel giorno e capita ogni tanto", () => {
  const giorni = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
  const rari = giorni.map((g) => vitaCasa({ oggi: g }).raro);
  const n = rari.filter(Boolean).length;
  assert.ok(n > 5 && n < 45, `giorni con un raro: ${n}`);
  assert.deepEqual(vitaCasa({ oggi: giorni[3] }).raro, vitaCasa({ oggi: giorni[3] }).raro);
  assert.ok(rari.filter(Boolean).every((r) => RARI.some((x) => x.tipo === r.tipo)));
});
