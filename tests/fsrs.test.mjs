import { test } from "node:test";
import assert from "node:assert/strict";
import { nuovaCarta, ripassa, anteprima, daRipassare, riepilogo, ricordo, intervallo, giorniFra, aggiungiGiorni, VOTI } from "../lib/fsrs.js";

const oggi = "2026-11-10";
const nuova = () => nuovaCarta({ id: "c1", materia: "Analisi", testo: "Teorema di Weierstrass", oggi });

test("il ricordo scende col tempo e vale il 90% all'intervallo di stabilità", () => {
  assert.ok(ricordo(0, 5) > 0.999);
  assert.ok(ricordo(10, 5) < ricordo(2, 5));
  assert.ok(Math.abs(ricordo(5, 5) - 0.9) < 0.001);          // con S = 5, dopo 5 giorni il ricordo è il 90%
  assert.equal(intervallo(5), 5);
});

test("la prima volta: più il voto è alto, più lontana la prossima", () => {
  const g = [1, 2, 3, 4].map((v) => giorniFra(oggi, ripassa(nuova(), v, oggi).due));
  assert.equal(g[0], 1);
  assert.ok(g[0] <= g[1] && g[1] < g[2] && g[2] < g[3], g.join());
});

test("ripassarla bene più volte allunga gli intervalli; sbagliarla li accorcia", () => {
  let c = ripassa(nuova(), VOTI.BENE, oggi);
  const i1 = giorniFra(c.ultima, c.due);
  c = ripassa(c, VOTI.BENE, c.due);
  const i2 = giorniFra(c.ultima, c.due);
  c = ripassa(c, VOTI.BENE, c.due);
  const i3 = giorniFra(c.ultima, c.due);
  assert.ok(i1 < i2 && i2 < i3, `${i1} ${i2} ${i3}`);
  const dopoErrore = ripassa(c, VOTI.DINUOVO, c.due);
  assert.equal(giorniFra(dopoErrore.ultima, dopoErrore.due), 1);
  assert.ok(dopoErrore.s < c.s);
  assert.equal(dopoErrore.errori, 1);
});

test("ripassarla in ritardo (quando l'avevi quasi dimenticata) rafforza di più che in anticipo", () => {
  const base = ripassa(ripassa(nuova(), 3, oggi), 3, aggiungiGiorni(oggi, 3));
  const presto = ripassa(base, 3, aggiungiGiorni(base.ultima, 1));
  const tardi = ripassa(base, 3, aggiungiGiorni(base.ultima, 30));
  assert.ok(tardi.s > presto.s, `${tardi.s} > ${presto.s}`);
});

test("le anteprime dei quattro pulsanti sono crescenti; un voto strano non cambia niente", () => {
  const c = ripassa(nuova(), 3, oggi);
  const a = anteprima(c, c.due);
  assert.ok(a[1] <= a[2] && a[2] <= a[3] && a[3] <= a[4], JSON.stringify(a));
  assert.equal(ripassa(c, 9, oggi), c);
});

test("da ripassare oggi: solo le scadute, quelle in pericolo prima; il riepilogo conta", () => {
  const a = ripassa(ripassa(nuova(), 3, "2026-10-01"), 3, "2026-10-05");          // vecchia: da tempo scaduta
  const b = { ...nuovaCarta({ id: "n", materia: "Fisica", testo: "Energia", oggi }), id: "n" };  // nuova
  const c = { ...ripassa(nuovaCarta({ id: "f", materia: "Fisica", testo: "x", oggi }), 4, oggi), id: "f" };  // non ancora scaduta
  const lista = daRipassare([b, c, a], oggi);
  assert.deepEqual(lista.map((x) => x.id), ["c1", "n"]);
  const r = riepilogo([a, b, c], oggi);
  assert.equal(r.totale, 3); assert.equal(r.oggi, 2); assert.equal(r.nuove, 1);
});
