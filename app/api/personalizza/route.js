import { NextResponse } from "next/server";
import OpenAI from "openai";
import { readNoteDi, addNotaDi, deleteNotaDi } from "@/lib/store";
import { freeLlmChain } from "@/lib/agents";
import { looksSensitive } from "@/lib/finanza";
import {
  PERSONALIZZA_NOTE_KIND,
  parsePersonalizzaDaNote,
  serializzaPersonalizza,
  unisciPersonalizza,
  validaPersonalizza,
  interpretaRichiestaStile,
  estraiPatchDaJsonAi,
} from "@/lib/personalizzaUtente";

async function interpretaStileConAiGratis(richiesta) {
  if (process.env.LOCAL_LLM_PRIVATE === "1" || looksSensitive(richiesta)) return null;
  const catena = freeLlmChain(process.env);
  if (!catena.length) return null;
  const prompt = `Sei lo Stilista di Jarvis. Traduci la richiesta dell'utente SOLO in JSON con uno o più di questi campi opzionali:
- accento: "vermiglio" | "blu" | "verde" | "viola" | "oro" | "rosa"
- testo: "piccolo" | "normale" | "grande"
- compatto: true | false
- tema: "light" | "dark" | "auto"
- personalita: breve frase in italiano (max 200 caratteri) sul tono delle risposte
- riepilogo: una frase breve in italiano su cosa hai applicato
Rispondi SOLO con l'oggetto JSON, senza altro testo.`;
  for (const cfg of catena.slice(0, 2)) {
    try {
      const client = new OpenAI({
        apiKey: cfg.apiKey,
        baseURL: cfg.baseURL,
        timeout: 8000,
        maxRetries: 0,
        ...(cfg.defaultHeaders ? { defaultHeaders: cfg.defaultHeaders } : {}),
      });
      const res = await client.chat.completions.create({
        model: cfg.model,
        max_tokens: 180,
        temperature: 0.2,
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: richiesta.slice(0, 240) },
        ],
      });
      const parsed = estraiPatchDaJsonAi(res.choices?.[0]?.message?.content || "");
      if (parsed.ok) return parsed;
    } catch {}
  }
  return null;
}

// Personalizzazione utente (Gruppo 1): colore accento, scala testo, compatto,
// personalità e comandi rapidi. Salvata nelle note del database (zero migrazioni).
export async function GET() {
  try {
    const note = await readNoteDi(PERSONALIZZA_NOTE_KIND);
    return NextResponse.json({ config: parsePersonalizzaDaNote(note) });
  } catch (error) {
    console.error("GET /api/personalizza fallita:", error);
    return NextResponse.json({ error: "lettura non riuscita" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }

  try {
    const note = await readNoteDi(PERSONALIZZA_NOTE_KIND);
    const corrente = parsePersonalizzaDaNote(note);

    let prossimo;
    let riepilogo = null;
    let tema = null;

    if (typeof body.richiesta === "string") {
      let esito = interpretaRichiestaStile(body.richiesta);
      if (!esito.ok) {
        const aiEsito = await interpretaStileConAiGratis(body.richiesta);
        if (aiEsito?.ok) esito = aiEsito;
      }
      if (!esito.ok) {
        return NextResponse.json({ error: esito.errore }, { status: 400 });
      }
      prossimo = unisciPersonalizza(corrente, esito.patch);
      riepilogo = esito.riepilogo;
      if (esito.tema) tema = esito.tema;
    } else if (body.config && typeof body.config === "object") {
      // Il pannello dello stile può essere rimasto aperto durante la scelta degli interessi.
      prossimo = validaPersonalizza({ ...body.config, interessi: corrente.interessi });
    } else {
      prossimo = unisciPersonalizza(corrente, body);
    }

    await addNotaDi(PERSONALIZZA_NOTE_KIND, serializzaPersonalizza(prossimo));
    // Teniamo pulita la tabella rimuovendo le versioni precedenti (non blocca se una fallisce).
    for (const vecchia of note) {
      if (vecchia?.id) await deleteNotaDi(PERSONALIZZA_NOTE_KIND, vecchia.id).catch(() => {});
    }

    return NextResponse.json({ config: prossimo, ...(riepilogo ? { riepilogo } : {}), ...(tema ? { tema } : {}) });
  } catch (error) {
    console.error("POST /api/personalizza fallita:", error);
    return NextResponse.json({ error: "salvataggio non riuscito" }, { status: 500 });
  }
}
