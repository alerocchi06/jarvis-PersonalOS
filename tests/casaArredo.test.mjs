import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO, MAX_ARREDO, posto, sanitizeArredo, aggiungi, togli, drawArredo } from "../lib/casaArredo.js";
import { W, H, roomRect, roomAt } from "../lib/casaPixel.js";

test("un oggetto messo in una stanza resta dentro, lontano dai muri; fuori stanza non si mette", () => {
  const r = roomRect("persone");
  const p = posto("pianta", r.x + 1, r.y + 1);
  assert.ok(p && p.x >= r.x + 3 && p.x <= r.x + r.w - 3 && p.y >= r.y + 12 && p.y <= r.y + r.h - 3);
  assert.equal(roomAt(p.x, p.y - 1), "persone");
  assert.equal(posto("pianta", 0, 0), null);            // il margine della tela
  assert.equal(posto("inesistente", r.x + 10, r.y + 20), null);
  assert.equal(posto("pianta", NaN, 4), null);
});

test("quadri e poster si appendono alla parete in fondo, qualunque sia il punto toccato", () => {
  const r = roomRect("persone");
  const p = posto("quadro", r.x + 20, r.y + 40);
  assert.equal(p.y, r.y + 9);
});

test("si aggiunge, si toglie quello più vicino, e c'è un tetto", () => {
  const r = roomRect("persone");
  let l = aggiungi([], "pianta", r.x + 20, r.y + 30, "a");
  l = aggiungi(l, "lampada", r.x + 30, r.y + 30, "b");
  assert.equal(l.length, 2);
  const a = l[0];
  const dopo = togli(l, a.x, a.y - 4);
  assert.deepEqual(dopo.map((x) => x.id), ["b"]);
  assert.equal(togli(l, 1, 1).length, 2);                 // lontano da tutto: non toglie niente
  let tanti = [];
  for (let i = 0; i < MAX_ARREDO + 5; i++) tanti = aggiungi(tanti, "cuscino", r.x + 10 + (i % 20), r.y + 30, `c${i}`);
  assert.equal(tanti.length, MAX_ARREDO);
});

test("quello che torna dal browser si ripulisce", () => {
  const r = roomRect("persone");
  const out = sanitizeArredo([{ id: "x", tipo: "pianta", x: r.x + 20, y: r.y + 30 }, { tipo: "boh", x: 1, y: 1 }, null, { tipo: "pianta", x: -5, y: 3 }]);
  assert.equal(out.length, 1);
  assert.deepEqual(sanitizeArredo("no"), []);
});

test("ogni oggetto del catalogo si disegna dentro la tela", () => {
  const calls = [];
  const ctx = { set fillStyle(v) { this._c = v; }, get fillStyle() { return this._c; }, fillRect(x, y, w, h) { calls.push([x, y, w, h]); } };
  const lista = [];
  for (const c of CATALOGO) for (const id of ["persone", "pianificatore", "giardino", "salute"]) {
    const r = roomRect(id);
    const nuova = aggiungi(lista, c.tipo, r.x + 4, r.y + 14);           // contro gli angoli
    lista.splice(0, lista.length, ...aggiungi(nuova, c.tipo, r.x + r.w - 4, r.y + r.h - 4));
  }
  drawArredo(ctx, lista);
  assert.ok(calls.length > 50);
  for (const [x, y, w, h] of calls) assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= W && y + h <= H, `fuori tela: ${[x, y, w, h]}`);
});
