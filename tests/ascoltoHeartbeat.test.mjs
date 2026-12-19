import { test } from "node:test";
import assert from "node:assert/strict";
import { avviaAscolto } from "../lib/ascoltoAmbientale.js";

test("avviaAscolto: il battito riavvia il microfono bloccato in silenzio sul browser", async () => {
  let avvii = 0;
  let aborti = 0;
  class FakeSR {
    start() { avvii += 1; }
    abort() { aborti += 1; }
  }

  const stop = avviaAscolto({
    SR: FakeSR,
    nome: "Jarvis",
    stato: () => {},
    invia: () => {},
    precedente: () => null,
    rivedi: () => {},
    sospendi: () => {},
    heartbeatMs: 25,
    ripartenzaHeartbeatMs: 5,
  });

  await new Promise((r) => setTimeout(r, 85));
  stop();
  assert.ok(avvii >= 2, `attesi almeno 2 avvii dal battito, avuti ${avvii}`);
  assert.ok(aborti >= 2, `attesi almeno 2 aborti puliti, avuti ${aborti}`);
});

test("avviaAscolto: senza heartbeatMs (es. bridge Mac) non fa riavvii periodici", async () => {
  let avvii = 0;
  class FakeSR {
    start() { avvii += 1; }
    abort() {}
  }

  const stop = avviaAscolto({
    SR: FakeSR,
    nome: "Jarvis",
    stato: () => {},
    invia: () => {},
    precedente: () => null,
    rivedi: () => {},
    sospendi: () => {},
    heartbeatMs: 0,
  });

  await new Promise((r) => setTimeout(r, 40));
  stop();
  assert.equal(avvii, 1);
});
