import { readVoiceUsageThisMonth, addVoiceUsage, VOICE_MONTHLY_CHAR_CAP } from "@/lib/store";
import { fetchT } from "@/lib/fetchTimeout";

// Voce a pagamento (ElevenLabs), solo server: la chiave non deve mai finire
// in un componente client. Usata da app/api/voice/route.js, con un tetto
// duro sotto ai 10.000 caratteri gratuiti del piano — deciso con l'utente
// per non spendere mai un euro. Il modello "turbo" costa metà crediti a
// carattere rispetto a quello di qualità piena: a parità di tetto, il
// doppio dei minuti di voce.
const MODEL_ID = "eleven_turbo_v2_5";

// L'ID si prende a mano dal pannello ElevenLabs (Voci → Roger → copia ID) e
// si mette in ELEVENLABS_VOICE_ID — non lo si chiede in automatico
// all'endpoint /v1/voices perché la chiave API è stata volutamente
// limitata al solo "Text to Speech" (vedi le impostazioni scelte quando è
// stata creata): interrogare l'elenco voci con quella chiave dà 401, per
// costruzione, e va bene così.
function voiceId() {
  const id = process.env.ELEVENLABS_VOICE_ID;
  if (!id) throw new Error("ELEVENLABS_VOICE_ID non configurata");
  return id;
}

export class VoiceQuotaExceededError extends Error {}

// Restituisce un Buffer con l'audio mp3, oppure lancia VoiceQuotaExceededError
// se il tetto mensile è già raggiunto — il chiamante decide cosa fare (la
// rotta risponde 429, il client passa alla voce di sistema).
export async function synthesizeSpeech(text) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY non configurata");

  const used = await readVoiceUsageThisMonth();
  if (used + text.length > VOICE_MONTHLY_CHAR_CAP) {
    throw new VoiceQuotaExceededError("quota vocale mensile esaurita");
  }

  const res = await fetchT(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId()}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: MODEL_ID,
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ha risposto ${res.status}`);

  // Scritto SOLO dopo una risposta riuscita — un tentativo fallito non deve
  // consumare quota che non è stata davvero usata.
  await addVoiceUsage(text.length);

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
