import { test } from "node:test";
import assert from "node:assert/strict";
import { nuovaMissione, aggiungiMissione, togliMissione, progresso, riassunto, MAX_MISSIONI } from "../lib/missione.js";

const now = new Date("2026-11-06T10:00:00Z");
const base = () => nuovaMissione({ titolo: "Sessione d'esami", passi: [{ frase: "studiare analisi entro lunedì", taskId: "t1" }, { frase: "ripassare fisica", taskId: "t2" }, { frase: "simulazione", taskId: "t3" }], now });

test("una missione ha titolo e passi, e id e data", () => {
  const m = base();
  assert.equal(m.titolo, "Sessione d'esami");
  assert.equal(m.creata, "2026-11-06");
  assert.equal(m.passi.length, 3);
  assert.equal(nuovaMissione({ titolo: "", passi: [{ frase: "x" }] }), null);
  assert.equal(nuovaMissione({ titolo: "x", passi: [] }), null);
  assert.equal(nuovaMissione({ titolo: "x", passi: [null, { frase: " " }] }), null);
});

test("l'avanzamento si calcola dai task completati; i task spariti non contano", () => {
  const m = base();
  const p = progresso(m, [{ id: "t1", completedAt: "2026-11-07" }, { id: "t2" }]);   // t3 non c'è più
  assert.equal(p.totale, 2);
  assert.equal(p.fatti, 1);
  assert.equal(p.percentuale, 50);
  assert.equal(p.prossimo, "ripassare fisica");
  assert.equal(p.finita, false);
  assert.equal(progresso(m, [{ id: "t1", completedAt: "x" }, { id: "t2", completedAt: "x" }, { id: "t3", completedAt: "x" }]).finita, true);
});

test("la riga di riassunto", () => {
  const m = base();
  assert.equal(riassunto(progresso(m, [{ id: "t1", completedAt: "x" }, { id: "t2" }, { id: "t3" }])), "Sessione d'esami: 1 passo su 3 (33%); adesso: ripassare fisica");
  assert.match(riassunto(progresso(m, [{ id: "t1", completedAt: "x" }, { id: "t2", completedAt: "x" }, { id: "t3", completedAt: "x" }])), /— finita$/);
});

test("si aggiunge in cima con un tetto, e si toglie per id", () => {
  let l = [];
  for (let i = 0; i < MAX_MISSIONI + 3; i++) l = aggiungiMissione(l, nuovaMissione({ titolo: `m${i}`, passi: [{ frase: "a" }], id: `id${i}`, now }));
  assert.equal(l.length, MAX_MISSIONI);
  assert.equal(l[0].id, `id${MAX_MISSIONI + 2}`);
  assert.equal(togliMissione(l, "id5").length, MAX_MISSIONI - 1);
  assert.deepEqual(aggiungiMissione(undefined, null), []);
});

test("un passo che non è diventato un task non blocca la missione", () => {
  const m = nuovaMissione({ titolo: "Trasloco", passi: [{ frase: "scatole", taskId: "t1" }, { frase: "chiamare Marco giovedì alle 15", taskId: null }], now });
  const p = progresso(m, [{ id: "t1", completedAt: "x" }]);
  assert.equal(p.totale, 1);
  assert.equal(p.finita, true);
});

test("la data della missione segue il fuso italiano anche dopo mezzanotte", () => {
  // 23:30 UTC in estate è già l'01:30 del giorno dopo in Italia
  const m = nuovaMissione({ titolo: "Notturna", passi: [{ frase: "step 1", taskId: "t1" }], now: new Date("2026-06-15T23:30:00Z") });
  assert.equal(m.creata, "2026-06-16");
});
