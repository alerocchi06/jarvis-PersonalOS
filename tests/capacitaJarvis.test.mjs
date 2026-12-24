import { test } from "node:test";
import assert from "node:assert/strict";
import { rilevaCapacitaBrowser, formattaLatenza, riepilogoCapacita } from "../lib/capacitaJarvis.js";

test("formattaLatenza formatta ms e secondi in italiano e gestisce valori mancanti", () => {
  assert.equal(formattaLatenza(420), "420 ms");
  assert.equal(formattaLatenza(1480), "1,5 s");
  assert.equal(formattaLatenza(0), "");
  assert.equal(formattaLatenza(-10), "");
  assert.equal(formattaLatenza(null), "");
  assert.equal(formattaLatenza(NaN), "");
});

test("rilevaCapacitaBrowser legge in sicurezza app Mac, voce locale, Obsidian e microfono", () => {
  assert.deepEqual(rilevaCapacitaBrowser(null), {
    appMac: false,
    voceMac: false,
    obsidianMac: false,
    microfonoWeb: false,
    voceInPausa: false,
  });

  const fakeWin = {
    webkit: { messageHandlers: { jarvisMac: {}, voceMac: {}, memoriaMac: {} } },
    jarvisVoceInPausa: false,
    webkitSpeechRecognition: function () {},
  };
  assert.deepEqual(rilevaCapacitaBrowser(fakeWin), {
    appMac: true,
    voceMac: true,
    obsidianMac: true,
    microfonoWeb: true,
    voceInPausa: false,
  });

  const fakeWinV2 = {
    webkit: { messageHandlers: { voceV2: {}, memoriaMac: {} } },
    jarvisVoceInPausa: true,
  };
  assert.deepEqual(rilevaCapacitaBrowser(fakeWinV2), {
    appMac: true,
    voceMac: true,
    obsidianMac: true,
    microfonoWeb: false,
    voceInPausa: true,
  });
});

test("riepilogoCapacita costruisce etichette chiare per stato locale, Mac e cloud", () => {
  const voci = riepilogoCapacita({
    browser: { appMac: true, voceMac: true, obsidianMac: true, microfonoWeb: false, voceInPausa: false },
    locale: { configurata: true, online: true, modello: "gemma4:12b", latenzaMs: 22 },
    macOnline: true,
  });
  assert.deepEqual(voci, ["Voce Mac", "Obsidian", "AI di casa (22 ms)", "Bot Mac"]);

  const offline = riepilogoCapacita({
    browser: { appMac: false, voceMac: false, obsidianMac: false, microfonoWeb: true, voceInPausa: false },
    locale: { configurata: true, online: false },
    macOnline: false,
  });
  assert.deepEqual(offline, ["AI di casa spenta (cloud)", "Microfono web"]);

  assert.deepEqual(riepilogoCapacita(), []);
});
