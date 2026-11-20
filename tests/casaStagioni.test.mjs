// La casa cambia con le stagioni: foglie, petali, albero di Natale. Solo a data, niente dati.
import { test } from "node:test";
import assert from "node:assert/strict";
import { W, H, ROOMS, makeChar } from "../lib/casaPixel.js";
import { drawFrame, stagioneDi } from "../lib/casaDraw.js";

const giorno = (m, g) => new Date(2026, m - 1, g, 12);

test("le date delle stagioni", () => {
  assert.equal(stagioneDi(giorno(12, 1)), "natale");
  assert.equal(stagioneDi(giorno(1, 6)), "natale");
  assert.equal(stagioneDi(giorno(1, 7)), null);
  assert.equal(stagioneDi(giorno(9, 22)), "autunno");
  assert.equal(stagioneDi(giorno(11, 10)), "autunno");
  assert.equal(stagioneDi(giorno(11, 30)), "autunno");
  assert.equal(stagioneDi(giorno(3, 21)), "primavera");
  assert.equal(stagioneDi(giorno(6, 20)), "primavera");
  assert.equal(stagioneDi(giorno(7, 15)), null);
  assert.equal(stagioneDi(giorno(2, 10)), null);
});

function fakeCtx() {
  const calls = [];
  return { calls, set fillStyle(v) { this._c = v; }, get fillStyle() { return this._c; }, fillRect(x, y, w, h) { calls.push([x, y, w, h, this._c]); }, drawImage() {}, save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} };
}

test("gli ornamenti stagionali si vedono e restano dentro la tela", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id)]));
  const senza = fakeCtx();
  drawFrame(senza, {}, chars, {}, 1, 12, "clear", null, null);
  for (const s of ["autunno", "primavera", "natale"]) {
    for (let i = 0; i < 200; i++) {
      const ctx = fakeCtx();
      drawFrame(ctx, {}, chars, {}, i / 5, 12, "clear", null, s);
      for (const [x, y, w, h] of ctx.calls) assert.ok(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `${s}: fuori tela ${[x, y, w, h]}`);
      if (i === 0) assert.ok(ctx.calls.length > senza.calls.length, `${s}: deve disegnare qualcosa in più`);
    }
  }
});
