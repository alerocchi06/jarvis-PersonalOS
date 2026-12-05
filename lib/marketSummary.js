import Anthropic from "@anthropic-ai/sdk";
import { chiediGratis } from "@/lib/iaGratis";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

// Un riassunto scritto, non un consiglio — descrive quello che i numeri
// già mostrano (chi si è mosso di più, in che direzione) senza mai dire
// cosa fare. Jarvis non è un consulente finanziario: il prompt lo vieta
// esplicitamente, non solo per prudenza ma perché quattro quotazioni non
// bastano per un giudizio serio, e presentarlo come tale sarebbe peggio
// che non scriverlo.
const SYSTEM_PROMPT = `Descrivi in italiano, in un breve paragrafo (massimo 4-5 frasi), l'andamento di oggi dei titoli che l'utente segue, a partire dai dati che ricevi.
Regole ferree:
- Solo descrizione di ciò che i dati mostrano (chi è salito, chi è sceso, di quanto, eventuali vicinanze a massimi/minimi delle 52 settimane).
- Non dare MAI consigli, raccomandazioni, previsioni, o giudizi su cosa fare (comprare, vendere, tenere) — non sei un consulente finanziario e non hai le informazioni per esserlo.
- Non usare frasi come "potrebbe essere un buon momento", "conviene", "è opportuno" o equivalenti.
- Tono diretto, niente introduzioni tipo "Ecco un riassunto".`;

export async function summarizeMarkets(items) {
  const usable = items.filter((it) => it.ok !== false);
  if (usable.length === 0) return null;
  // Quotazioni pubbliche, niente di personale: prima l'AI gratuita (regola dell'8 nov 2026); Anthropic solo se non risponde.
  const gratis = await chiediGratis({ compito: "mercati", system: SYSTEM_PROMPT, user: JSON.stringify(usable), maxTokens: 400 });
  if (gratis) return gratis;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const response = await client.messages.create({
      model,
      max_tokens: 300,
      ...senzaPensiero(model),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: JSON.stringify(usable) }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    return text.trim() || null;
  } catch {
    return null;
  }
}
