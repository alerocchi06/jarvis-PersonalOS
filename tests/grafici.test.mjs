import { test } from "node:test";
import assert from "node:assert/strict";
import { ultimiGiorni, iniziale, serieGiornaliera, apertiPerGiorno, fetteCiambella } from "../lib/grafici.js";

test("gli ultimi giorni e le loro iniziali", () => {
  assert.deepEqual(ultimiGiorni("2026-12-05", 3), ["2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.deepEqual(ultimiGiorni("2026-12-05", 7).map(iniziale), ["D", "L", "M", "M", "G", "V", "S"]);
});

test("un valore per giorno, null dove manca", () => {
  const righe = [{ date: "2026-12-05", calories: 1240 }, { date: "2026-12-03", calories: 2100 }, { date: "2026-12-04", calories: 0 }];
  assert.deepEqual(serieGiornaliera(righe, "calories", "2026-12-05", 3), [2100, null, 1240]);
  assert.deepEqual(serieGiornaliera(null, "calories", "2026-12-05", 2), [null, null]);
});

test("task aperti a fine giornata: creati entro il giorno, non ancora chiusi", () => {
  const ch = (iso) => iso.slice(0, 10);
  const tasks = [
    { createdAt: "2026-12-01T10:00:00Z", completedAt: null },
    { createdAt: "2026-12-02T10:00:00Z", completedAt: "2026-12-04T09:00:00Z" },
    { createdAt: "2026-12-05T08:00:00Z", completedAt: null },
    { createdAt: null },
  ];
  assert.deepEqual(apertiPerGiorno(tasks, "2026-12-05", 5, ch), [1, 2, 2, 1, 2]);
});

test("ciambella: le 4 categorie più care e Altro", () => {
  const f = fetteCiambella([{ category: "Svago", total: 72 }, { category: "Cibo", total: 148.4 }, { category: "Libri", total: 32 }, { category: "Trasporti", total: 60 }, { category: "Regali", total: 10 }, { category: "Bar", total: 5.5 }, { category: "Zero", total: 0 }]);
  assert.deepEqual(f.map((x) => x.nome), ["Cibo", "Svago", "Trasporti", "Libri", "Altro"]);
  assert.equal(f.at(-1).valore, 15.5);
  assert.deepEqual(fetteCiambella([]), []);
});
