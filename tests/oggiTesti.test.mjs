import { test } from "node:test";
import assert from "node:assert/strict";
import { rigaTraguardo, oreSonno, sonnoRecente, tappeDelGiorno } from "../lib/oggiTesti.js";

test("la riga del traguardo", () => {
  assert.equal(rigaTraguardo({ titolo: "Analisi 2", tipo: "esame", giorni: 4 }), "Esame di Analisi 2 tra 4 giorni");
  assert.equal(rigaTraguardo({ titolo: "Lisbona", tipo: "viaggio", giorni: 1 }), "Lisbona domani");
  assert.equal(rigaTraguardo({ titolo: "Concerto", tipo: "evento", giorni: 0 }), "Concerto oggi");
  assert.equal(rigaTraguardo(null), "");
});

test("le ore di sonno", () => {
  assert.equal(oreSonno(7.17), "7 h 10");
  assert.equal(oreSonno(8), "8 h");
  assert.equal(oreSonno(6.999), "7 h");
  assert.equal(oreSonno(null), "—");
  assert.equal(oreSonno(0), "—");
  const righe = [{ date: "2026-12-04", sleepHours: 6.5 }, { date: "2026-12-05", sleepHours: null }];
  assert.equal(sonnoRecente(righe, "2026-12-05", "2026-12-04"), 6.5);
  assert.equal(sonnoRecente([{ date: "2026-12-05", sleepHours: 7 }], "2026-12-05", "2026-12-04"), 7);
  assert.equal(sonnoRecente([], "2026-12-05", "2026-12-04"), null);
});

test("le tappe della giornata: al massimo 5, segnato il prossimo", () => {
  const ev = (h, fine) => ({ start: `2026-12-05T${h}:00:00Z`, end: `2026-12-05T${fine}:00:00Z` });
  const eventi = [ev("09", "10"), ev("11", "12"), ev("15", "16"), ev("18", "19"), { start: "2026-12-05", allDay: true }];
  const t = tappeDelGiorno(eventi, Date.parse("2026-12-05T13:00:00Z"));
  assert.equal(t.length, 4);
  assert.deepEqual(t.map((x) => x.adesso), [false, false, true, false]);
  const tanti = Array.from({ length: 8 }, (_, i) => ev(String(8 + i).padStart(2, "0"), String(9 + i).padStart(2, "0")));
  const u = tappeDelGiorno(tanti, Date.parse("2026-12-05T13:30:00Z"));
  assert.equal(u.length, 5);
  assert.ok(u.some((x) => x.adesso));
  assert.equal(tappeDelGiorno(tanti, Date.parse("2026-12-05T23:00:00Z")).filter((x) => x.adesso).length, 0);
  assert.deepEqual(tappeDelGiorno([], 0), []);
});
