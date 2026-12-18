import { test } from "node:test";
import assert from "node:assert/strict";
import { provaVoce, stopSpeaking } from "../lib/speech.js";

test("Cambio di voce, errore e risposta tardiva non confermano una voce sbagliata", async t => {
  const vecchi = new Map(["Audio","window","fetch"].map(k => [k, globalThis[k]]));
  t.after(() => {
    stopSpeaking();
    for (const [k,v] of vecchi) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  const esiti = [], testi = new Set();
  let audio, sblocca;
  globalThis.window = new EventTarget();
  globalThis.Audio = class {
    constructor() { audio = this; }
    pause() {}
    async play() { this.onplaying(); }
  };
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "/api/voce");
    const { anteprima, voce, testo } = JSON.parse(opts.body);
    assert.equal(anteprima, true);
    testi.add(testo);
    if (voce === "lenta") await new Promise(resolve => { sblocca = resolve; });
    return new Response("audio", {status: voce === "assente" ? 502 : 200});
  };
  const prova = nome => provaVoce(nome, esito => esiti.push([nome, esito]));
  const lenta = prova("lenta");
  const prima = prova("prima");
  await new Promise(resolve => setImmediate(resolve));
  const seconda = prova("seconda");
  await new Promise(resolve => setImmediate(resolve));
  audio.onended();
  sblocca();
  await Promise.all([lenta, prima, seconda]);
  await prova("assente");
  assert.deepEqual(esiti, [["prima","ok"],["seconda","ok"],["assente","errore"]]);
  assert.equal(testi.size, 1);
});
