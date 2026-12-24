// Motore vocale opzionale Google Gemini TTS ("Charon" — voce maschile profonda e calma).
// Rispetta lo scudo privacy: sul piano gratuito NON invia mai testi sensibili (soldi, salute, mail private)
// né esce in modalità solo locale (LOCAL_LLM_PRIVATE=1). Converte il PCM L16 24kHz di Gemini in WAV standard.
import { looksSensitive } from "./finanza.js";

export const GEMINI_CHARON_ID = "gemini-charon";
export const GEMINI_TTS_DEFAULT_MODEL = "gemini-2.5-flash-preview-tts";

// Verifica se il testo può essere sintetizzato con Gemini TTS rispettando lo scudo privacy.
export function puoUsareGeminiTts(testo, env = process.env) {
  if (!env?.GEMINI_API_KEY) return { ok: false, motivo: "chiave_mancante" };
  if (env.LOCAL_LLM_PRIVATE === "1") return { ok: false, motivo: "solo_locale" };
  const testoPulito = String(testo || "").trim();
  if (!testoPulito) return { ok: false, motivo: "testo_vuoto" };
  // Sul piano gratuito Google può usare gli input: mai inviare frasi sensibili (soldi, salute, mail).
  if (env.GEMINI_TTS_PAID !== "1" && looksSensitive(testoPulito)) {
    return { ok: false, motivo: "privacy_sensibile" };
  }
  return { ok: true, motivo: "consentito" };
}

// Estrae la frequenza di campionamento dal mimeType di Gemini (es. "audio/L16;codec=pcm;rate=24000").
export function sampleRateDaMime(mimeType = "") {
  const m = String(mimeType || "").match(/rate=(\d{4,6})/i);
  const hz = m ? Number(m[1]) : 24000;
  return Number.isFinite(hz) && hz >= 8000 && hz <= 48000 ? hz : 24000;
}

// Avvolge PCM 16-bit signed little-endian mono in un contenitore WAV standard riproducibile da tutti i browser.
export function pcm16ToWav(pcmBuffer, sampleRate = 24000, channels = 1) {
  const pcm = Buffer.isBuffer(pcmBuffer) ? pcmBuffer : Buffer.from(pcmBuffer || []);
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export async function sintetizzaGeminiCharon(testo, {
  env = process.env,
  fetchImpl = globalThis.fetch,
  voiceName = "Charon",
  timeoutMs = 15000,
} = {}) {
  const check = puoUsareGeminiTts(testo, env);
  if (!check.ok) return null;

  const model = (env.GEMINI_TTS_MODEL || GEMINI_TTS_DEFAULT_MODEL).trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  try {
    const r = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: String(testo).trim() }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) {
      console.error(`voceGeminiCharon fallita: HTTP ${r.status}`);
      return null;
    }
    const data = await r.json().catch(() => null);
    const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
    const inline = part?.inlineData;
    if (!inline?.data) return null;

    const raw = Buffer.from(inline.data, "base64");
    if (!raw.length) return null;

    const mime = String(inline.mimeType || "audio/L16;codec=pcm;rate=24000");
    if (/audio\/(wav|mpeg|mp3|ogg)/i.test(mime)) {
      return { buffer: raw, mime: mime.split(";")[0], provider: "gemini-charon" };
    }
    const wav = pcm16ToWav(raw, sampleRateDaMime(mime), 1);
    return { buffer: wav, mime: "audio/wav", provider: "gemini-charon" };
  } catch (err) {
    console.error("voceGeminiCharon fallita:", err?.message || err);
    return null;
  }
}
