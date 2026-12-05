import Anthropic from "@anthropic-ai/sdk";

// lo stesso modello veloce della classificazione (lib/classify.js): dividere una nota in frasi è un lavoro semplice, e qui si aspetta
// PRIMA di classificare (5 dic 2026: con Sonnet erano secondi in più a ogni nota lunga). Resta Anthropic: sono parole personali.
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

function extractJsonArray(raw) {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Una nota vocale dettata di getto ("richiamare Marco per il progetto e
// anche comprare il latte, e ricordami che sabato ho la palestra") è più
// di una cosa sola — ma la cattura normale (classify.js) presume sempre
// una frase, un'intenzione. Questo non sostituisce quella pipeline: la
// precede solo per decidere se vale la pena dividerla, con la conferma
// dell'utente prima di registrare qualunque cosa (Parte 6).
export async function splitVoiceNote(text) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return [text];

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 500,
      thinking: { type: "disabled" },
      system:
        'Il testo è una nota vocale dettata di getto, che può contenere una o più cose distinte da fare, ricordare o registrare. Dividila in frasi indipendenti, una per ogni pensiero o azione separata — non spezzare a metà una singola frase o idea. Se il testo descrive una sola cosa, restituisci un array con quel testo, invariato o quasi. Ogni frase deve restare comprensibile da sola, senza il resto del contesto. Rispondi SOLO con un array JSON di stringhe, senza testo prima o dopo.',
      messages: [{ role: "user", content: text }],
    });
    const raw = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJsonArray(raw);
    const fragments = (parsed || [])
      .map((f) => (typeof f === "string" ? f.trim() : ""))
      .filter(Boolean);
    return fragments.length > 0 ? fragments : [text];
  } catch {
    return [text];
  }
}
