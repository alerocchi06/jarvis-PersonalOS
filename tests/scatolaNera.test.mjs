import { test } from "node:test";
import assert from "node:assert/strict";
import { lineaDelTempo } from "../lib/scatolaNera.js";

test("mette in fila i fatti per giorno e segna i giorni fuori dal solito", () => {
  const r = lineaDelTempo({
    da: "2026-11-30", a: "2026-12-02",
    spese: [
      { description: "caffè", amount: 2, createdAt: "2026-11-30T08:00:00Z" },
      { description: "cena fuori", amount: 85, createdAt: "2026-12-01T20:00:00Z" },
      { description: "stipendio", amount: 900, createdAt: "2026-12-01T09:00:00Z", kind: "entrata" },
      { description: "pane", amount: 3, createdAt: "2026-12-02T10:00:00Z" },
    ],
    logs: [{ date: "2026-12-01", health: { sleepHours: 5 }, meals: [{}, {}] }, { date: "2026-12-02", health: { sleepHours: 8 } }],
    tasks: [
      { title: "a", createdAt: "2026-11-30T10:00:00Z", completedAt: "2026-12-02T10:00:00Z" },
      { title: "b", createdAt: "2026-12-01T10:00:00Z", completedAt: null, fascia: "in-ritardo" },
    ],
    eventi: [{ title: "Lezione", start: "2026-12-01T08:00:00Z" }, { title: "Compleanno", start: "2026-12-01T00:00:00Z", allDay: true }],
  });
  assert.deepEqual(r.giorni.map((g) => g.giorno), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  assert.equal(r.giorni[1].spesa, 85, "le entrate non sono spese");
  assert.deepEqual(r.giorni[1].impegni, ["Lezione"], "gli eventi di tutto il giorno non contano");
  assert.equal(r.giorni[1].sonno, 5);
  assert.equal(r.giorni[2].fatti, 1);
  assert.ok(r.segnali.some((s) => /2026-12-01: spesi 85 €/.test(s)));
  assert.ok(r.segnali.some((s) => /dormito solo 5 ore/.test(s)));
  assert.ok(r.segnali.some((s) => /1 task sono ancora in ritardo/.test(s)));
  assert.equal(r.totali.spesa, 90);
  assert.equal(r.totali.mediaSonno, 6.5);
});

test("un periodo tranquillo non ha segnali", () => {
  const r = lineaDelTempo({ da: "2026-12-01", a: "2026-12-02", spese: [{ description: "pane", amount: 3, createdAt: "2026-12-01T10:00:00Z" }] });
  assert.deepEqual(r.segnali, []);
});
