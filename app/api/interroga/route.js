import { NextResponse } from "next/server";
import OpenAI from "openai";
import { freeLlmConfig } from "@/lib/agents";
import { buildInterrogaMessages, parseTurno, DOMANDE } from "@/lib/interrogazione";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Un turno dell'interrogazione simulata (components/InterrogazioneCard.js). Senza stato: il browser
// rimanda la storia a ogni turno. Gratis (Groq); se non c'è, niente interrogazione.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const materia = typeof body?.materia === "string" ? body.materia.trim().slice(0, 80) : "";
  const argomenti = Array.isArray(body?.argomenti) ? body.argomenti.filter((a) => typeof a === "string").map((a) => a.trim().slice(0, 100)).filter(Boolean).slice(0, 20) : [];
  const storia = Array.isArray(body?.storia) ? body.storia.filter((t) => t && typeof t.domanda === "string" && typeof t.risposta === "string").slice(0, DOMANDE).map((t) => ({ domanda: t.domanda.slice(0, 400), risposta: t.risposta.slice(0, 800) })) : [];
  if (!materia) return NextResponse.json({ error: "serve la materia" }, { status: 400 });
  const cfg = freeLlmConfig(process.env);
  if (!cfg) return NextResponse.json({ error: "L'interrogazione usa l'AI gratuita, che qui non è collegata." }, { status: 503 });
  try {
    const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 20000, maxRetries: 1 });
    const res = await client.chat.completions.create({ model: cfg.model, max_tokens: 700, temperature: 0.5, messages: buildInterrogaMessages({ materia, argomenti, storia }) });
    const turno = parseTurno(res.choices?.[0]?.message?.content);
    if (!turno) return NextResponse.json({ error: "Il professore non ha risposto in modo chiaro: riprova." }, { status: 502 });
    // alla quinta risposta il giudizio finale è obbligatorio, anche se il modello avesse fatto un'altra domanda
    if (storia.length >= DOMANDE && !turno.finale) return NextResponse.json({ error: "Non sono riuscito a chiudere l'interrogazione: riprova." }, { status: 502 });
    return NextResponse.json(turno);
  } catch (error) {
    console.error("interroga: non disponibile:", error?.message || error);
    return NextResponse.json({ error: "Il professore non è raggiungibile: riprova tra poco." }, { status: 502 });
  }
}
