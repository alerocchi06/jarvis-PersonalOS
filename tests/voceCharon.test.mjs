import test from "node:test";
import assert from "node:assert/strict";
import {
  puoUsareGeminiTts,
  sampleRateDaMime,
  pcm16ToWav,
  sintetizzaGeminiCharon,
} from "../lib/voceCharon.js";

test("puoUsareGeminiTts rispetta chiave mancante, solo locale e scudo privacy", () => {
  assert.equal(puoUsareGeminiTts("Ciao Mario", {}).ok, false);
  assert.equal(puoUsareGeminiTts("Ciao Mario", { GEMINI_API_KEY: "k", LOCAL_LLM_PRIVATE: "1" }).motivo, "solo_locale");
  assert.equal(puoUsareGeminiTts("Hai speso 45 euro ieri", { GEMINI_API_KEY: "k" }).motivo, "privacy_sensibile");
  assert.equal(puoUsareGeminiTts("Hai speso 45 euro ieri", { GEMINI_API_KEY: "k", GEMINI_TTS_PAID: "1" }).ok, true);
  assert.equal(puoUsareGeminiTts("Oggi a Milano c'è il sole.", { GEMINI_API_KEY: "k" }).ok, true);
});

test("pcm16ToWav produce intestazione RIFF/WAVE valida con sample rate corretto", () => {
  const pcm = Buffer.from([0, 0, 1, 0, 2, 0, 3, 0]);
  const wav = pcm16ToWav(pcm, sampleRateDaMime("audio/L16;codec=pcm;rate=24000"), 1);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt32LE(40), pcm.length);
  assert.equal(wav.length, 44 + pcm.length);
});

test("sintetizzaGeminiCharon converte risposta PCM base64 in audio/wav e non invia mai dati sensibili", async () => {
  let chiamate = 0;
  const fakeFetch = async (_url, init) => {
    chiamate++;
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Charon");
    return {
      ok: true,
      async json() {
        return {
          candidates: [{
            content: {
              parts: [{
                inlineData: {
                  mimeType: "audio/L16;codec=pcm;rate=24000",
                  data: Buffer.from([10, 20, 30, 40]).toString("base64"),
                },
              }],
            },
          }],
        };
      },
    };
  };

  // Frase sensibile bloccata prima ancora della rete
  const bloccata = await sintetizzaGeminiCharon("Il tuo stipendio è di 2000 euro", {
    env: { GEMINI_API_KEY: "test-key" },
    fetchImpl: fakeFetch,
  });
  assert.equal(bloccata, null);
  assert.equal(chiamate, 0);

  // Frase neutra sintetizzata in WAV
  const ok = await sintetizzaGeminiCharon("Buongiorno, oggi hai lezione alle nove.", {
    env: { GEMINI_API_KEY: "test-key" },
    fetchImpl: fakeFetch,
  });
  assert.equal(chiamate, 1);
  assert.equal(ok.provider, "gemini-charon");
  assert.equal(ok.mime, "audio/wav");
  assert.equal(ok.buffer.toString("ascii", 0, 4), "RIFF");
});
