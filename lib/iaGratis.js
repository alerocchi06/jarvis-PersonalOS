// L'AI gratuita per i lavori semplici (regola dell'8 nov 2026: gratuita di default, Anthropic solo per i lavori complessi e per i
// dati sensibili — soldi, salute, posta). Prova IN CASCATA tutti i servizi gratuiti configurati (Groq → Nemotron 3 su OpenRouter /
// NVIDIA NIM → Gemini, vedi freeLlmChain in lib/agents.js) e restituisce il testo, oppure null solo se falliscono tutti: solo allora
// chi la chiama ripiega su Anthropic (Haiku 5.5).
// Chi la chiama deve aver già escluso i dati sensibili (looksSensitive in lib/finanza.js): QUI non si controlla niente.
// Non fa altro che una chiamata; il costo è zero, ma si registra comunque (serve a vedere quanto lavoro fa).
import OpenAI from "openai";
import { freeLlmChain } from "@/lib/agents";
import { circuitoLocaleDisponibile, segnaLocaleErrore, segnaLocaleOk } from "@/lib/iaLocale";
import { recordApiCall } from "@/lib/store";

// Rimuove eventuali blocchi di ragionamento <think>...</think> (es. modelli Nemotron 3 / reasoning) così JSON e testi escono puliti.
function pulisciPensiero(raw) {
  return String(raw || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export async function chiediGratis({ compito, system, user, maxTokens = 600, timeoutMs = 15000 }) {
  const catena = freeLlmChain(process.env);
  if (!catena.length) return null;
  for (const cfg of catena) {
    if (cfg.locale && !circuitoLocaleDisponibile()) continue;
    try {
      const client = new OpenAI({
        apiKey: cfg.apiKey,
        baseURL: cfg.baseURL,
        timeout: cfg.locale ? Math.min(timeoutMs, 6000) : timeoutMs,
        maxRetries: 0,
        ...(cfg.defaultHeaders ? { defaultHeaders: cfg.defaultHeaders } : {}),
      });
      const res = await client.chat.completions.create({
        model: cfg.model,
        max_tokens: maxTokens,
        ...(cfg.provider === "groq" ? { reasoning_effort: "low" } : {}),
        messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: user }],
      });
      const testo = pulisciPensiero(res.choices?.[0]?.message?.content);
      if (!testo) {
        if (cfg.locale) segnaLocaleErrore();
        console.error(`${compito}: AI gratuita (${cfg.provider}) ha risposto vuoto, provo la prossima`);
        continue;
      }
      if (cfg.locale) segnaLocaleOk();
      recordApiCall({
        kind: `${compito}-gratis:${cfg.provider}`,
        inputTokens: res.usage?.prompt_tokens || 0,
        outputTokens: res.usage?.completion_tokens || 0,
        webSearches: 0,
        costUsd: 0,
      }).catch(() => {});
      return testo;
    } catch (error) {
      if (cfg.locale) segnaLocaleErrore();
      console.error(`${compito}: AI gratuita (${cfg.provider}) non disponibile, provo la prossima:`, error?.message || error);
    }
  }
  return null;
}
