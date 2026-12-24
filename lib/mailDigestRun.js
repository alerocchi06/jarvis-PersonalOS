// Chiama il modello per il riepilogo della posta. Regola del 13 nov 2026 (decisa con l'utente, cambia quella dell'8 nov): prima l'AI
// GRATUITA (Groq); Anthropic solo come pezza se la gratuita non risponde o sbaglia il formato.
import Anthropic from "@anthropic-ai/sdk";
import { recordApiCall } from "@/lib/store";
import { chiediGratis } from "@/lib/iaGratis";
import { SYSTEM, buildDigestPrompt, parseDigest } from "@/lib/mailDigest";
import { MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

export async function classifyMails(mails) {
  const user = buildDigestPrompt(mails);
  const gratis = await chiediGratis({ compito: "posta", system: SYSTEM, user, maxTokens: 800, timeoutMs: 25000 });
  if (gratis) {
    const parsed = parseDigest(gratis, mails.length);
    if (parsed) return { parsed, provider: "gratis" };
    console.error("riepilogo posta: l'AI gratuita ha risposto in modo non valido, ripiego su Anthropic");
  }
  if (process.env.LOCAL_LLM_PRIVATE === "1" || !process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 50_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || MODELLO_HAIKU;
  const res = await client.messages.create({ model, ...senzaPensiero(model), max_tokens: 800, system: SYSTEM, messages: [{ role: "user", content: user }] });
  const parsed = parseDigest(res.content?.map((b) => b.text || "").join(""), mails.length);
  if (!parsed) return null;
  recordApiCall({ kind: "posta", inputTokens: res.usage?.input_tokens || 0, outputTokens: res.usage?.output_tokens || 0, webSearches: 0, costUsd: 0.0006 }).catch(() => {});
  return { parsed, provider: "claude" };
}
