// L'AI gratuita per i lavori semplici (regola dell'8 nov 2026: gratuita di default, Anthropic solo per i lavori complessi e per i
// dati sensibili — soldi, salute, posta). Una funzione sola che prova il servizio gratuito configurato (Groq o Gemini, vedi
// freeLlmConfig in lib/agents.js) e restituisce il testo, oppure null: chi la chiama ripiega allora su Anthropic.
// Chi la chiama deve aver già escluso i dati sensibili (looksSensitive in lib/finanza.js): QUI non si controlla niente.
// Non fa altro che una chiamata; il costo è zero, ma si registra comunque (serve a vedere quanto lavoro fa).
import OpenAI from "openai";
import { freeLlmConfig } from "@/lib/agents";
import { recordApiCall } from "@/lib/store";

export async function chiediGratis({ compito, system, user, maxTokens = 600, timeoutMs = 15000 }) {
  const cfg = freeLlmConfig(process.env);
  if (!cfg) return null;
  try {
    const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: timeoutMs, maxRetries: 0 });
    const res = await client.chat.completions.create({
      model: cfg.model,
      max_tokens: maxTokens,
      ...(cfg.provider === "groq" ? { reasoning_effort: "low" } : {}),
      messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: user }],
    });
    const testo = String(res.choices?.[0]?.message?.content || "").trim();
    recordApiCall({ kind: `${compito}-gratis:${cfg.provider}`, inputTokens: res.usage?.prompt_tokens || 0, outputTokens: res.usage?.completion_tokens || 0, webSearches: 0, costUsd: 0 }).catch(() => {});
    return testo || null;
  } catch (error) {
    console.error(`${compito}: AI gratuita (${cfg.provider}) non disponibile, ripiego su Anthropic:`, error?.message || error);
    return null;
  }
}
