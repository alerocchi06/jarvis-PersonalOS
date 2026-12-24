import test from "node:test";
import assert from "node:assert/strict";
import {
  vuoleRispostaVocale,
  preparaTestoAudioTelegram,
  estensioneDaMime,
} from "../lib/telegramVoce.js";

test("vuoleRispostaVocale si attiva con nota vocale o richiesta esplicita", () => {
  assert.equal(vuoleRispostaVocale({ daVocale: true, testo: "che ore sono" }), true);
  assert.equal(vuoleRispostaVocale({ daVocale: false, testo: "Dimmi cosa ho oggi e rispondimi a voce" }), true);
  assert.equal(vuoleRispostaVocale({ daVocale: false, testo: "Mandami un vocale sul meteo" }), true);
  assert.equal(vuoleRispostaVocale({ daVocale: false, testo: "Che impegni ho domani?" }), false);
});

test("preparaTestoAudioTelegram rimuove URL/simboli e taglia a fine frase", () => {
  const pulito = preparaTestoAudioTelegram("**Ecco**: domani piove. Vedi https://meteo.it/milano • porta l'ombrello!");
  assert.equal(pulito.includes("https://"), false);
  assert.equal(pulito.includes("**"), false);
  assert.ok(pulito.includes("domani piove."));

  const lungo = "Prima frase chiara e completa. ".repeat(40);
  const tagliato = preparaTestoAudioTelegram(lungo, 200);
  assert.ok(tagliato.length <= 200);
  assert.ok(tagliato.endsWith("."));
});

test("estensioneDaMime mappa correttamente wav, ogg e mp3", () => {
  assert.equal(estensioneDaMime("audio/wav"), "wav");
  assert.equal(estensioneDaMime("audio/ogg"), "ogg");
  assert.equal(estensioneDaMime("audio/mpeg"), "mp3");
});
