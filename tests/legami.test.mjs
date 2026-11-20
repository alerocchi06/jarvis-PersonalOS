import { test } from "node:test";
import assert from "node:assert/strict";
import { trovaLegami, pearson, giornoDopo, riepilogoSonno, SOGLIA_SONNO } from "../lib/legami.js";

// 20 giorni: sonno alternato corto/lungo; nelle notti corte l'umore è più basso e la spesa più alta
function giorni(n = 20) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const corto = i % 2 === 0;
    const d = new Date(Date.UTC(2026, 9, 1 + i, 12)).toISOString().slice(0, 10);
    out.push({ date: d, sonno: corto ? 5.5 + (i % 4) * 0.1 : 8 - (i % 3) * 0.1, umore: corto ? 2 + (i % 3 === 0 ? 1 : 0) : 4, spesa: corto ? 30 + i : 10 + (i % 3), passi: 6000 + (i % 5) * 10, kcal: 2000, allenamento: i % 3 === 0 });
  }
  return out;
}

test("pearson: correlazione perfetta, nulla e non calcolabile", () => {
  assert.equal(Math.round(pearson([1, 2, 3, 4], [2, 4, 6, 8]) * 100) / 100, 1);
  assert.equal(Math.round(pearson([1, 2, 3, 4], [8, 6, 4, 2]) * 100) / 100, -1);
  assert.equal(pearson([1, 1, 1], [1, 2, 3]), null);
  assert.equal(pearson([1, 2], [1, 2]), null);
});

test("trova che dopo notti corte l'umore è più basso e la spesa più alta", () => {
  const l = trovaLegami(giorni());
  const chiavi = l.map((x) => x.chiave);
  assert.ok(chiavi.includes("umore"), "manca il legame con l'umore");
  assert.ok(chiavi.includes("spesa"), "manca il legame con la spesa");
  const umore = l.find((x) => x.chiave === "umore");
  assert.match(umore.testo, /notti sotto le 7 ore/);
  assert.ok(/spendi in media € \d+ in più/.test(l.find((x) => x.chiave === "spesa").testo));
  assert.ok(!chiavi.includes("kcal"), "kcal costanti: nessun legame da dire");
});

test("con poca storia o gruppi troppo piccoli non dice niente", () => {
  assert.deepEqual(trovaLegami(giorni(8)), []);
  const quasiTutteLunghe = giorni().map((g, i) => ({ ...g, sonno: i === 0 ? 5 : 8 }));
  assert.deepEqual(trovaLegami(quasiTutteLunghe), []);
  assert.deepEqual(trovaLegami([]), []);
});

test("l'allenamento di un giorno contro il sonno della notte dopo", () => {
  const g = [];
  for (let i = 0; i < 24; i++) {
    const allenato = i % 2 === 0;
    const d = new Date(Date.UTC(2026, 9, 1 + i, 12)).toISOString().slice(0, 10);
    g.push({ date: d, allenamento: allenato, sonno: i > 0 && (i - 1) % 2 === 0 ? 8 : 6.5 });
  }
  const l = trovaLegami(g).find((x) => x.chiave === "allenamento");
  assert.ok(l, "legame con l'allenamento non trovato");
  assert.match(l.testo, /Dopo un giorno di allenamento dormi in media 1,5 ore in più/);
});

test("giorno dopo e riepilogo del sonno", () => {
  assert.equal(giornoDopo("2026-10-31"), "2026-11-01");
  assert.equal(giornoDopo("2026-12-31"), "2027-01-01");
  const r = riepilogoSonno([{ date: "2026-11-07", sonno: 6 }, { date: "2026-11-06", sonno: 8 }, { date: "2026-11-05", sonno: null }], "2026-11-07");
  assert.equal(r.ultima.ore, 6);
  assert.equal(r.ultima.oggi, true);
  assert.equal(r.media7, 7);
  assert.equal(r.corte7, 1);
  assert.equal(r.notti, 2);
  assert.equal(SOGLIA_SONNO, 7);
});
