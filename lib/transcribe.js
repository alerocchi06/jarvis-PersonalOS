import OpenAI from "openai";

// L'audio di Telegram arriva in formato OGG (Parte 8): con un MIME sbagliato
// o un nome file senza estensione, Whisper non protesta — restituisce una
// trascrizione vuota. Per questo il nome e il tipo qui sotto sono espliciti.
export async function transcribeAudio(buffer, filename = "voice.ogg") {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY mancante in .env.local");

  const client = new OpenAI({ apiKey });
  const file = new File([buffer], filename, { type: "audio/ogg" });

  const transcription = await client.audio.transcriptions.create({
    file,
    model: "whisper-1",
  });

  return transcription.text || "";
}
