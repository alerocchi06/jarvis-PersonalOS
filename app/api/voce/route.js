import { NextResponse } from "next/server";
import { preparaTestoVoce } from "@/lib/voceTesto";

// La voce di Jarvis (19 nov 2026): trasforma una frase in audio con le voci neurali italiane di Azure (piano gratuito F0: 500.000
// caratteri al mese, nessun abbonamento). Non è un modello di linguaggio: legge ad alta voce un testo già scritto dall'app.
// Si chiama solo quando l'utente accende la voce. Servono AZURE_SPEECH_KEY e AZURE_SPEECH_REGION; senza, risponde 503 e la Home
// ripiega sulla voce del telefono. AZURE_SPEECH_VOICE (facoltativa) sceglie la voce: it-IT-DiegoNeural (predefinita), it-IT-IsabellaNeural, it-IT-ElsaNeural.
const MAX_CARATTERI = 500;   // una frase di Jarvis è breve; un tetto protegge la quota gratuita

const esc = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));

export async function POST(request) {
  const chiave = process.env.AZURE_SPEECH_KEY;
  const regione = process.env.AZURE_SPEECH_REGION;
  const body = await request.json().catch(() => null);
  const lingua = body?.lingua === "en" ? "en" : "it";
  const grezzo = typeof body?.testo === "string" ? body.testo.trim().slice(0, MAX_CARATTERI) : "";
  const testo = preparaTestoVoce(grezzo, lingua);
  if (!testo) return NextResponse.json({ error: "serve un testo" }, { status: 400 });
  // Prima Deepgram (voci neurali italiane Aura-2; 200 $ di credito alla registrazione, senza carta e senza scadenza: bastano per anni),
  // poi Azure se c'è la sua chiave. Senza nessuna delle due: 503 e la Home usa la voce del telefono.
  if (process.env.DEEPGRAM_API_KEY) return voceDeepgram(testo, typeof body?.voce === "string" ? body.voce : "", lingua);
  if (!chiave || !regione || !/^[a-z0-9-]+$/i.test(regione)) return NextResponse.json({ error: "voce non configurata" }, { status: 503 });
  const voce = /^it-IT-[A-Za-z0-9]+Neural$/.test(process.env.AZURE_SPEECH_VOICE || "") ? process.env.AZURE_SPEECH_VOICE : "it-IT-DiegoNeural";
  const ssml = `<speak version="1.0" xml:lang="it-IT"><voice name="${voce}">${esc(testo)}</voice></speak>`;
  try {
    const r = await fetch(`https://${regione}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": chiave, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "voce-app" },
      body: ssml,
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return NextResponse.json({ error: "voce non disponibile" }, { status: 502 });
    return new NextResponse(await r.arrayBuffer(), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
  } catch {
    return NextResponse.json({ error: "voce non disponibile" }, { status: 502 });
  }
}

const VOCI_DEEPGRAM = ["cesare", "cinzia", "demetra", "dionisio", "elio", "flavio", "livia", "maia", "melia", "perseo"].map((n) => `aura-2-${n}-it`);
async function voceDeepgram(testo, scelta, lingua = "it") {
  const voce = lingua === "en" ? "aura-2-apollo-en" : VOCI_DEEPGRAM.includes(scelta) ? scelta : VOCI_DEEPGRAM.includes(process.env.DEEPGRAM_VOICE) ? process.env.DEEPGRAM_VOICE : "aura-2-flavio-it";
  // bit_rate=32000: ottimo per la voce parlata e 33% più leggero da scaricare su telefono
  const url = `https://api.deepgram.com/v1/speak?model=${voce}&encoding=mp3&bit_rate=32000`;
  const init = {
    method: "POST",
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: testo }),
  };
  let ultimoErrore = "";
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        // Streaming diretto del body MP3 senza aspettare tutto arrayBuffer()
        const body = r.body || (await r.arrayBuffer());
        return new NextResponse(body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
      }
      ultimoErrore = `HTTP ${r.status}`;
      // Riprova solo su errori temporanei (429 / 5xx), non su 4xx definitivi
      if (r.status < 500 && r.status !== 429) break;
    } catch (error) {
      ultimoErrore = error?.name === "TimeoutError" ? "timeout" : (error?.message || "errore rete");
    }
  }
  console.error(`voceDeepgram (${voce}) fallita: ${ultimoErrore}`);
  return NextResponse.json({ error: "voce non disponibile" }, { status: 502 });
}
