import { NextResponse } from "next/server";
import OpenAI from "openai";
import { freeLlmConfig } from "@/lib/agents";
import { looksFinancial, looksSensitive } from "@/lib/finanza";
import { readMemory } from "@/lib/store";
import { SYSTEM_IMPARA, buildImparaPrompt, parseFatto, giaNoto } from "@/lib/impara";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Propone UNA cosa che Jarvis ha imparato dall'ultimo scambio (o niente). Non salva nulla:
// salvare tocca all'utente, con un tocco su "Sì". Gratis (Groq); soldi e salute restano fuori.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  const a = typeof body?.a === "string" ? body.a.trim() : "";
  const cfg = freeLlmConfig(process.env);
  if (!cfg || q.length < 20 || !a || looksSensitive(`${q} ${a}`)) return NextResponse.json({ fatto: null });
  try {
    const known = (await readMemory(40)).map((m) => m.text);
    const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 12000, maxRetries: 0 });
    const res = await client.chat.completions.create({ model: cfg.model, max_tokens: 150, messages: [{ role: "system", content: SYSTEM_IMPARA }, { role: "user", content: buildImparaPrompt(q, a, known) }] });
    const fatto = parseFatto(res.choices?.[0]?.message?.content, looksFinancial);
    return NextResponse.json({ fatto: fatto && !giaNoto(fatto, known) ? fatto : null });
  } catch (error) {
    console.error("impara: non disponibile:", error?.message || error);
    return NextResponse.json({ fatto: null });
  }
}
