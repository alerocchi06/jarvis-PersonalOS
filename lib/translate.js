import Anthropic from "@anthropic-ai/sdk";
import { chiediGratis } from "@/lib/iaGratis";
import { looksSensitive } from "@/lib/finanza";
import { MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

// Solo per la voce (vedi CaptureBar.js, risposta alle domande): lo schermo
// resta in italiano, l'inglese esiste solo per farla dire meglio dalla
// voce di ElevenLabs. Haiku, non Sonnet — una traduzione non ha bisogno
// del modello più bravo, e costa una frazione (verificato: ~0.1-0.2
// centesimi di dollaro a domanda).
const MODEL = MODELLO_HAIKU;

const SYSTEM_PROMPT =
  "Translate the given Italian text into natural spoken English, as if a person were saying it out loud. Reply with ONLY the translation — no quotes, no notes, no preamble.";

// Un fallimento qui (chiave assente, rete giù) non deve mai lasciare
// Jarvis muto: si torna il testo italiano com'era, che ElevenLabs legge
// comunque (con un accento, ma legge) — mai peggio di prima.
export async function translateToEnglishForSpeech(text) {
  if (!text) return text;
  // Una risposta che parla di soldi o di salute NON esce verso un servizio gratuito (regola dell'8 nov 2026): resta su Anthropic.
  if (!looksSensitive(text)) {
    const gratis = await chiediGratis({ compito: "traduzione", system: SYSTEM_PROMPT, user: text, maxTokens: 500 });
    if (gratis) return gratis;
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return text;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const res = await client.messages.create({
      model: MODEL,
      ...senzaPensiero(MODEL),
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: text }],
    });
    const block = res.content?.find((b) => b.type === "text");
    return block?.text?.trim() || text;
  } catch (error) {
    console.error("traduzione per la voce fallita:", error);
    return text;
  }
}
