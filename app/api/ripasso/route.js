import { NextResponse } from "next/server";
import OpenAI from "openai";
import { freeLlmConfig } from "@/lib/agents";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SISTEMA = `Sei un tutor universitario. Dato un argomento di una materia, scrivi UNA domanda di ripasso (da esame orale, chiara e precisa) e la risposta modello in 2-4 frasi, in italiano, senza markdown.
Rispondi SOLO con JSON: {"domanda":"...","risposta":"..."}`;

// Una domanda di ripasso (con la risposta da mostrare dopo) per una carta della ripetizione a intervalli
// (components/RipassoCard.js). Gratis (Groq). Se non c'è, la scheda funziona lo stesso: ti chiede di spiegare l'argomento.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const materia = typeof body?.materia === "string" ? body.materia.trim().slice(0, 80) : "";
  const argomento = typeof body?.argomento === "string" ? body.argomento.trim().slice(0, 160) : "";
  if (!materia || !argomento) return NextResponse.json({ error: "mancano materia o argomento" }, { status: 400 });
  const cfg = freeLlmConfig(process.env);
  if (!cfg) return NextResponse.json({ domanda: null, risposta: null });
  try {
    const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 15000, maxRetries: 1 });
    const res = await client.chat.completions.create({ model: cfg.model, max_tokens: 400, temperature: 0.6, messages: [{ role: "system", content: SISTEMA }, { role: "user", content: `Materia: ${materia}\nArgomento: ${argomento}` }] });
    const m = (res.choices?.[0]?.message?.content || "").match(/\{[\s\S]*\}/);
    const d = m ? JSON.parse(m[0]) : null;
    const domanda = typeof d?.domanda === "string" ? d.domanda.trim().slice(0, 300) : null;
    const risposta = typeof d?.risposta === "string" ? d.risposta.trim().slice(0, 700) : null;
    return NextResponse.json({ domanda: domanda && risposta ? domanda : null, risposta: domanda && risposta ? risposta : null });
  } catch (error) {
    console.error("ripasso: domanda non disponibile:", error?.message || error);
    return NextResponse.json({ domanda: null, risposta: null });
  }
}
