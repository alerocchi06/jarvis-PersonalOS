import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeechStream, provaVoceLocale, speakSmart, stopSpeaking } from "../lib/speech.js";

const WAV_BASE64 = Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt ").toString("base64");

function setupAmbiente(t, { postMessage, fetchImpl }) {
  const vecchi = new Map(["Audio", "window", "fetch"].map((k) => [k, globalThis[k]]));
  t.after(() => {
    stopSpeaking();
    for (const [k, v] of vecchi) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  const win = new EventTarget();
  if (postMessage) {
    win.webkit = { messageHandlers: { voceMac: { postMessage } } };
  }
  globalThis.window = win;
  const riprodotti = [];
  globalThis.Audio = class {
    pause() {}
    async play() {
      riprodotti.push(this.src);
      this.onplaying?.();
      setImmediate(() => this.onended?.());
    }
  };
  globalThis.fetch = fetchImpl || (async () => { throw new Error("fetch non attesa"); });
  return { riprodotti };
}

test("speakSmart usa voceMac in italiano con testo normalizzato e senza chiamare /api/voce", async (t) => {
  const ricevuti = [];
  let chiamateRete = 0;
  const { riprodotti } = setupAmbiente(t, {
    postMessage: async (testo) => {
      ricevuti.push(testo);
      return WAV_BASE64;
    },
    fetchImpl: async () => {
      chiamateRete += 1;
      return new Response("audio", { status: 200 });
    },
  });
  let finito = false;
  await speakSmart("Hai speso 15 € alle 14:30.", { onEnd: () => { finito = true; } });
  assert.equal(finito, true);
  assert.equal(chiamateRete, 0);
  assert.equal(riprodotti.length, 1);
  assert.deepEqual(ricevuti, ["Hai speso quindici euro alle quattordici e trenta."]);
});

test("speakSmart in inglese salta voceMac e usa /api/voce", async (t) => {
  let chiamateLocali = 0;
  const chiamateRete = [];
  setupAmbiente(t, {
    postMessage: async () => {
      chiamateLocali += 1;
      return WAV_BASE64;
    },
    fetchImpl: async (url, opts) => {
      chiamateRete.push({ url, body: JSON.parse(opts.body) });
      return new Response("audio", { status: 200 });
    },
  });
  await speakSmart("Added to the shopping list.", { lingua: "en" });
  assert.equal(chiamateLocali, 0);
  assert.equal(chiamateRete.length, 1);
  assert.equal(chiamateRete[0].url, "/api/voce");
  assert.equal(chiamateRete[0].body.lingua, "en");
});

test("speakSmart ripiega su /api/voce se voceMac fallisce prima di parlare", async (t) => {
  let chiamateLocali = 0;
  let chiamateRete = 0;
  setupAmbiente(t, {
    postMessage: async () => {
      chiamateLocali += 1;
      throw new Error("voce non disponibile");
    },
    fetchImpl: async () => {
      chiamateRete += 1;
      return new Response("audio", { status: 200 });
    },
  });
  let finito = false;
  await speakSmart("Ciao Mario.", { onEnd: () => { finito = true; } });
  assert.equal(chiamateLocali, 1);
  assert.equal(chiamateRete, 1);
  assert.equal(finito, true);
});

test("createSpeechStream legge le frasi italiane con voceMac senza rete", async (t) => {
  const ricevuti = [];
  let chiamateRete = 0;
  setupAmbiente(t, {
    postMessage: async (testo) => {
      ricevuti.push(testo);
      return WAV_BASE64;
    },
    fetchImpl: async () => {
      chiamateRete += 1;
      return new Response("audio", { status: 200 });
    },
  });
  await new Promise((resolve) => {
    const stream = createSpeechStream({ lingua: "it", onEnd: resolve });
    stream.push("Prima frase pronta per partire. ");
    stream.push("Seconda frase da 20 €.");
    stream.finish();
  });
  assert.equal(chiamateRete, 0);
  assert.equal(ricevuti.length, 2);
  assert.match(ricevuti[1], /venti euro/);
});

test("provaVoceLocale usa solo voceMac e non ripiega mai su /api/voce", async (t) => {
  let chiamateRete = 0;
  const esiti = [];
  setupAmbiente(t, {
    postMessage: async () => WAV_BASE64,
    fetchImpl: async () => {
      chiamateRete += 1;
      return new Response("audio", { status: 200 });
    },
  });
  await provaVoceLocale((e) => esiti.push(e));
  assert.deepEqual(esiti, ["ok"]);
  assert.equal(chiamateRete, 0);

  // Senza ponte locale: deve segnalare errore senza chiamare la rete.
  delete globalThis.window.webkit;
  await provaVoceLocale((e) => esiti.push(e));
  assert.deepEqual(esiti, ["ok", "errore"]);
  assert.equal(chiamateRete, 0);
});
