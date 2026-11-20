import { NextResponse } from "next/server";
import OpenAI from "openai";
import { freeLlmConfig } from "@/lib/agents";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SISTEMA_RISPOSTA = `Sei il tutor dell'utente, studente universitario. Ti do alcuni ESTRATTI dei suoi appunti, ognuno preceduto da [file p.pagina], e una domanda. Rispondi in italiano, in modo chiaro e breve (al massimo 8 frasi), usando SOLO le informazioni degli estratti. Dopo ogni affermazione importante cita la fonte tra parentesi quadre, per esempio [Analisi.pdf p.12]. Se gli estratti non bastano a rispondere, di' esattamente: «Negli appunti non lo trovo» e dì cosa manca. Non inventare formule o definizioni. Testo semplice, senza markdown.`;
const SISTEMA_DOMANDA = `Sei un professore. Dall'ESTRATTO degli appunti che ti do, scrivi UNA domanda d'esame orale precisa e la risposta modello (2-4 frasi), usando solo l'estratto. Italiano, senza markdown. Rispondi SOLO con JSON: {"domanda":"...","risposta":"..."}`;

const pulisci = (e) => (e && typeof e.doc === "string" && typeof e.testo === "string" && Number.isFinite(Number(e.pagina)) ? { doc: e.doc.slice(0, 80), pagina: Math.floor(Number(e.pagina)), testo: e.testo.slice(0, 1200) } : null);

// Risponde dagli appunti (o scrive una domanda da un estratto). Gli appunti vivono nel browser: qui arrivano solo i
// pezzi pertinenti alla domanda, mai l'archivio, e non si salva niente. Gratis (Groq).
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const cfg = freeLlmConfig(process.env);
  if (!cfg) return NextResponse.json({ error: "Gli appunti usano l'AI gratuita, che qui non è collegata." }, { status: 503 });
  const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 20000, maxRetries: 1 });
  try {
    if (body?.azione === "domanda") {
      const e = pulisci(body.estratto);
      if (!e) return NextResponse.json({ error: "estratto non valido" }, { status: 400 });
      const res = await client.chat.completions.create({ model: cfg.model, max_tokens: 450, temperature: 0.6, messages: [{ role: "system", content: SISTEMA_DOMANDA }, { role: "user", content: `[${e.doc} p.${e.pagina}] ${e.testo}` }] });
      const m = (res.choices?.[0]?.message?.content || "").match(/\{[\s\S]*\}/);
      const d = m ? JSON.parse(m[0]) : null;
      if (typeof d?.domanda !== "string" || typeof d?.risposta !== "string") return NextResponse.json({ error: "Non sono riuscito a scrivere la domanda: riprova." }, { status: 502 });
      return NextResponse.json({ domanda: d.domanda.trim().slice(0, 300), risposta: d.risposta.trim().slice(0, 700), fonte: `${e.doc} p.${e.pagina}` });
    }
    const domanda = typeof body?.domanda === "string" ? body.domanda.trim().slice(0, 400) : "";
    const estratti = (Array.isArray(body?.estratti) ? body.estratti : []).map(pulisci).filter(Boolean).slice(0, 8);
    if (!domanda) return NextResponse.json({ error: "scrivi una domanda" }, { status: 400 });
    if (!estratti.length) return NextResponse.json({ risposta: "Negli appunti non lo trovo: nessun passaggio parla di questo. Prova con altre parole, o carica gli appunti giusti.", fonti: [] });
    const user = `Estratti:\n${estratti.map((e) => `[${e.doc} p.${e.pagina}] ${e.testo}`).join("\n\n")}\n\nDomanda: ${domanda}`;
    const res = await client.chat.completions.create({ model: cfg.model, max_tokens: 600, temperature: 0.2, messages: [{ role: "system", content: SISTEMA_RISPOSTA }, { role: "user", content: user }] });
    const risposta = (res.choices?.[0]?.message?.content || "").trim();
    if (!risposta) return NextResponse.json({ error: "Nessuna risposta: riprova." }, { status: 502 });
    return NextResponse.json({ risposta: risposta.slice(0, 1500), fonti: [...new Set(estratti.map((e) => `${e.doc} p.${e.pagina}`))] });
  } catch (error) {
    console.error("appunti: non disponibile:", error?.message || error);
    return NextResponse.json({ error: "Non riesco a rispondere adesso: riprova tra poco." }, { status: 502 });
  }
}
