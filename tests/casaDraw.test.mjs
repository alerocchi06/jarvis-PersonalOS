import { test } from "node:test";
import assert from "node:assert/strict";
import { W, H, ROOMS, makeChar, stepChar, makePet } from "../lib/casaPixel.js";
import { drawStatic, drawFrame, LOOKS, nightAmount } from "../lib/casaDraw.js";

// Una tela finta che si limita a ricordare cosa le è stato chiesto di disegnare.
function fakeCtx() {
  const calls = [];
  return { calls, set fillStyle(v) { this._c = v; }, get fillStyle() { return this._c; }, fillRect(x, y, w, h) { calls.push([x, y, w, h, this._c]); }, drawImage() {}, save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} };
}

test("tutto il disegno fermo sta dentro la tela e ha colori", () => {
  const ctx = fakeCtx();
  drawStatic(ctx);
  assert.ok(ctx.calls.length > 300);
  for (const [x, y, w, h, c] of ctx.calls) {
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= W && y + h <= H, `fuori tela: ${[x, y, w, h]}`);
    assert.ok(typeof c === "string" && c.length >= 4, "colore mancante");
  }
});

test("le parti vive e i personaggi non escono mai dalla tela, in nessuno stato", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id)]));
  const working = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, true]));
  for (const mode of ["work", "done", undefined]) {
    for (let i = 0; i < 400; i++) {
      for (const ch of Object.values(chars)) stepChar(ch, 1 / 15, mode);
      const ctx = fakeCtx();
      drawFrame(ctx, {}, chars, mode === "work" ? working : {}, i / 15);
      for (const [x, y, w, h] of ctx.calls) assert.ok(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `fuori tela in ${mode}: ${[x, y, w, h]}`);
    }
  }
});

test("ogni agente ha il suo aspetto, tutti diversi", () => {
  const ids = Object.keys(ROOMS);
  for (const id of ids) assert.ok(LOOKS[id] && LOOKS[id].shirt && LOOKS[id].acc, id);
  assert.equal(new Set(ids.map((i) => LOOKS[i].acc)).size, ids.length, "accessori doppi");
});

test("giorno, tramonto e notte: il buio sale e scende in modo continuo", () => {
  for (const h of [7, 9, 12, 15, 18.99]) assert.equal(nightAmount(h), 0, String(h));
  for (const h of [22, 23.5, 0, 3, 4.99]) assert.equal(nightAmount(h), 1, String(h));
  assert.ok(nightAmount(20.5) > 0 && nightAmount(20.5) < 1);
  assert.ok(nightAmount(5.5) > 0 && nightAmount(5.5) < 1);
  // senza salti: due ore vicine differiscono di poco
  for (let h = 0; h < 24; h += 0.25) assert.ok(Math.abs(nightAmount(h + 0.25) - nightAmount(h)) < 0.2, `salto a ${h}`);
});

test("di notte tutto resta dentro la tela, con e senza qualcuno al lavoro", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id)]));
  for (const hour of [0, 3, 6, 12, 19.5, 21, 23.9]) {
    for (const working of [{}, { salute: true }, { generale: true, finanze: true }]) {
      const ctx = fakeCtx();
      drawFrame(ctx, {}, chars, working, 5, hour);
      for (const [x, y, w, h] of ctx.calls) assert.ok(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `fuori tela alle ${hour}: ${[x, y, w, h]}`);
    }
  }
});

import { weatherKind, skyColor, umoreGatto } from "../lib/casaDraw.js";

test("il meteo dell'app diventa un tipo di tempo, e il cielo cambia con l'ora e col meteo", () => {
  assert.equal(weatherKind("sereno"), "clear");
  assert.equal(weatherKind("coperto"), "cloud");
  assert.equal(weatherKind("pioggia"), "rain");
  assert.equal(weatherKind("rovesci"), "rain");
  assert.equal(weatherKind("neve"), "snow");
  assert.equal(weatherKind("temporale"), "storm");
  assert.equal(weatherKind("nebbia"), "fog");
  assert.equal(weatherKind(undefined), "clear");
  assert.notEqual(skyColor(12, "clear"), skyColor(2, "clear"));
  assert.notEqual(skyColor(12, "clear"), skyColor(12, "rain"));
  assert.match(skyColor(19, "clear"), /^rgb\(\d+,\d+,\d+\)$/);
});

test("ogni tempo si disegna senza uscire dalla tela", () => {
  const chars = Object.fromEntries(Object.keys(ROOMS).map((id) => [id, makeChar(id)]));
  for (const kind of ["clear", "cloud", "rain", "storm", "snow", "fog"]) for (const hour of [6.5, 12, 19, 23]) {
    const ctx = fakeCtx();
    drawFrame(ctx, { width: W, height: H }, chars, {}, 3.7, hour, kind, Object.assign(makePet(), { state: ["walk", "sit", "sleep"][Math.floor(hour) % 3] }));
    for (const [x, y, w, h] of ctx.calls) assert.ok(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `fuori tela con ${kind} alle ${hour}: ${[x, y, w, h]}`);
  }
});

test("il gatto è felice se le abitudini di oggi sono fatte, triste se a sera non ne ha fatta nessuna", () => {
  assert.equal(umoreGatto({ done: 5, total: 5 }, 10), "felice");
  assert.equal(umoreGatto({ done: 0, total: 5 }, 19), "triste");
  assert.equal(umoreGatto({ done: 0, total: 5 }, 10), null);
  assert.equal(umoreGatto({ done: 2, total: 5 }, 20), null);
  assert.equal(umoreGatto({ done: 0, total: 0 }, 20), null);
  assert.equal(umoreGatto(undefined, 20), null);
});

test("il ritratto accanto al titolo: dentro il suo riquadro, anche il cuoco col cappello", async () => {
  const { ritrattoRects } = await import("../lib/casaDraw.js");
  for (const chi of ["pianificatore", "finanze", "salute", "generale", "cuoco"]) {
    const r = ritrattoRects(chi);
    assert.ok(r.length > 10, chi);
    for (const [x, y, w, h] of r) assert.ok(x >= 0 && y >= 0 && x + w <= 11 && y + h <= 18, `${chi}: ${x},${y},${w},${h}`);
  }
  assert.deepEqual(ritrattoRects("nessuno"), []);
});
