// Motore vocale neurale server-side condiviso da /api/voce e dal briefing vocale WhatsApp (/podcast).
// Catena con passaggio automatico al motore di riserva: Cartesia (se configurato) → Deepgram Aura-2 → Azure Speech → Gemini Charon (con scudo privacy).
import { preparaTestoVoce } from "@/lib/voceTesto";
import { GEMINI_CHARON_ID, sintetizzaGeminiCharon } from "@/lib/voceCharon";

const VOCI_DEEPGRAM = ["cesare", "cinzia", "demetra", "dionisio", "elio", "flavio", "livia", "maia", "melia", "perseo"].map((n) => `aura-2-${n}-it`);
const escXml = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));

async function provaCartesia(testo, lingua = "it") {
  const apiKey = process.env.CARTESIA_API_KEY;
  if (!apiKey) return null;
  const voiceId = process.env.CARTESIA_VOICE_ID || "a0e99841-438c-4a64-b679-ae501e7d6091";
  const model = process.env.CARTESIA_MODEL || "sonic-3";
  try {
    const r = await fetch("https://api.cartesia.ai/tts/bytes", {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Cartesia-Version": "2025-04-16",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model_id: model,
        transcript: testo,
        voice: { mode: "id", id: voiceId },
        output_format: { container: "mp3", sample_rate: 24000, bit_rate: 64000 },
        language: lingua === "en" ? "en" : "it",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      console.error(`voceCartesia fallita: HTTP ${r.status}`);
      return null;
    }
    return { buffer: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg", provider: "cartesia" };
  } catch (err) {
    console.error("voceCartesia fallita:", err?.message || err);
    return null;
  }
}

async function provaDeepgram(testo, scelta = "", lingua = "it", { stream = false } = {}) {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) return null;
  const voce = lingua === "en"
    ? "aura-2-apollo-en"
    : VOCI_DEEPGRAM.includes(scelta)
      ? scelta
      : VOCI_DEEPGRAM.includes(process.env.DEEPGRAM_VOICE)
        ? process.env.DEEPGRAM_VOICE
        : "aura-2-flavio-it";
  const url = `https://api.deepgram.com/v1/speak?model=${voce}&encoding=mp3&bit_rate=48000`;
  const init = {
    method: "POST",
    headers: { Authorization: `Token ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: testo }),
  };
  let ultimoErrore = "";
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        if (stream && r.body) return { stream: r.body, mime: "audio/mpeg", provider: "deepgram" };
        return { buffer: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg", provider: "deepgram" };
      }
      ultimoErrore = `HTTP ${r.status}`;
      if (r.status < 500 && r.status !== 429) break;
    } catch (error) {
      ultimoErrore = error?.name === "TimeoutError" ? "timeout" : (error?.message || "errore rete");
    }
  }
  console.error(`voceDeepgram (${voce}) fallita: ${ultimoErrore}`);
  return null;
}

async function provaAzure(testo) {
  const chiave = process.env.AZURE_SPEECH_KEY;
  const regione = process.env.AZURE_SPEECH_REGION;
  if (!chiave || !regione || !/^[a-z0-9-]+$/i.test(regione)) return null;
  const voce = /^it-IT-[A-Za-z0-9]+Neural$/.test(process.env.AZURE_SPEECH_VOICE || "") ? process.env.AZURE_SPEECH_VOICE : "it-IT-DiegoNeural";
  const ssml = `<speak version="1.0" xml:lang="it-IT"><voice name="${voce}">${escXml(testo)}</voice></speak>`;
  try {
    const r = await fetch(`https://${regione}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": chiave,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "voce-app",
      },
      body: ssml,
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return null;
    return { buffer: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg", provider: "azure" };
  } catch {
    return null;
  }
}

export function voceNeuraleConfigurata(env = process.env) {
  return Boolean(
    env.CARTESIA_API_KEY
    || env.DEEPGRAM_API_KEY
    || (env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION)
    || (env.GEMINI_API_KEY && env.LOCAL_LLM_PRIVATE !== "1")
  );
}

/** Sintetizza un testo italiano/inglese in audio provando i motori configurati in ordine di qualità/riserva. */
export async function sintetizzaVoce(grezzo, { voce = "", lingua = "it", maxChars = 500, stream = false, anteprima = false } = {}) {
  const pulito = preparaTestoVoce(String(grezzo || "").trim().slice(0, maxChars), lingua);
  if (!pulito) return null;
  if (anteprima) {
    if (voce === GEMINI_CHARON_ID) return sintetizzaGeminiCharon(pulito);
    if (lingua !== "it" || !VOCI_DEEPGRAM.includes(voce)) return null;
    return provaDeepgram(pulito, voce, lingua, { stream });
  }
  // Se l'utente ha scelto esplicitamente Gemini Charon, proviamo quello (con scudo privacy) e ripieghiamo sugli altri.
  // Se ha scelto una voce Deepgram, usiamo Deepgram per primo con ripiego sugli altri.
  const ordine = voce === GEMINI_CHARON_ID
    ? [() => sintetizzaGeminiCharon(pulito), () => provaDeepgram(pulito, "", lingua, { stream }), () => provaCartesia(pulito, lingua), () => provaAzure(pulito)]
    : VOCI_DEEPGRAM.includes(voce)
      ? [() => provaDeepgram(pulito, voce, lingua, { stream }), () => provaCartesia(pulito, lingua), () => provaAzure(pulito), () => sintetizzaGeminiCharon(pulito)]
      : [() => provaCartesia(pulito, lingua), () => provaDeepgram(pulito, voce, lingua, { stream }), () => provaAzure(pulito), () => sintetizzaGeminiCharon(pulito)];
  for (const fn of ordine) {
    const out = await fn();
    if (out) return out;
  }
  return null;
}
