import { NextResponse } from "next/server";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { freeLlmConfig } from "@/lib/agents";
import { BOT_AUTOMAZIONI, EVENTI, EVENTI_PRIVATI_PER_BOT, CONDIZIONI, AZIONI, FASCE_PROGRAMMA, validaRegola } from "@/lib/automazioni";
import { eDatoPrivatoPerBotMac } from "@/lib/mausbotPonte";
import { looksSensitive } from "@/lib/finanza";
import { MODELLO_HAIKU, senzaPensiero } from "@/lib/modelliClaude";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SISTEMA = `Traduci una richiesta in italiano dell'utente in UNA regola "se… allora…" per Jarvis.
Rispondi SOLO con un JSON valido senza markdown:
{"nome":"...","quando":"...","se":{"tipo":"...","valore":null},"allora":{"azione":"...","bot":"Clover","testo":"..."}}

Valori consentiti:
- "quando": ${Object.keys(EVENTI).join(", ")}
  • spesa (condizioni: qualsiasi, importo_sopra [numero €], categoria, testo_contiene)
  • task_chiuso (condizioni: qualsiasi, testo_contiene, progetto)
  • abitudine_fatta (condizioni: qualsiasi, testo_contiene)
  • peso (condizioni: qualsiasi, valore_sopra, valore_sotto)
  • sonno (condizioni: qualsiasi, valore_sotto, valore_sopra)
  • email_ricevuta (condizioni: qualsiasi, mittente_contiene, testo_contiene)
  • appuntamento (condizioni: qualsiasi, testo_contiene)
  • programma (condizioni: fascia con valore tra ${FASCE_PROGRAMMA.map(([k]) => k).join(", ")})
- "allora.azione": ${Object.keys(AZIONI).join(", ")}
  • crea_task: crea un task per oggi
  • nota: salva una nota in memoria
  • avvisa_whatsapp: manda un avviso su WhatsApp e Notifiche
  • chiedi_bot_mac: fa lavorare un bot sul Mac (campo "bot" tra: ${BOT_AUTOMAZIONI.join(", ")}) — NON usarla mai per spese, peso, sonno o email private!
  • crea_evento: segna un promemoria in calendario
- Nel "testo" puoi usare segnaposto come {testo}, {importo}, {categoria}, {valore}, {mittente}.
- Dai un "nome" corto (max 40 caratteri).`;

async function chiediModello(frase) {
  const free = looksSensitive(frase) ? null : freeLlmConfig(process.env);
  if (free) {
    try {
      const client = new OpenAI({ apiKey: free.apiKey, baseURL: free.baseURL, timeout: 18000, maxRetries: 1 });
      const res = await client.chat.completions.create({
        model: free.model,
        max_tokens: 400,
        temperature: 0.2,
        messages: [
          { role: "system", content: SISTEMA },
          { role: "user", content: frase },
        ],
      });
      const txt = res.choices?.[0]?.message?.content || "";
      if (txt.includes("{")) return txt;
    } catch {}
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20000, maxRetries: 1 });
    const res = await client.messages.create({
      model: MODELLO_HAIKU,
      max_tokens: 400,
      ...senzaPensiero(MODELLO_HAIKU),
      system: SISTEMA,
      messages: [{ role: "user", content: frase }],
    });
    return res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  }
  return "";
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const frase = typeof body?.frase === "string" ? body.frase.trim().slice(0, 300) : "";
  if (!frase) return NextResponse.json({ error: "Scrivi la regola in italiano." }, { status: 400 });

  try {
    const raw = await chiediModello(frase);
    const a = raw.indexOf("{");
    const b = raw.lastIndexOf("}");
    if (a < 0 || b < a) return NextResponse.json({ error: "Non sono riuscito a trasformarla in una regola — prova a riscriverla più semplice." }, { status: 422 });
    const parsed = JSON.parse(raw.slice(a, b + 1));
    let nota = null;
    if (
      parsed?.allora?.azione === "chiedi_bot_mac" &&
      (EVENTI_PRIVATI_PER_BOT.has(parsed?.quando) || eDatoPrivatoPerBotMac(parsed?.allora?.testo))
    ) {
      parsed.allora = { azione: "avvisa_whatsapp", testo: parsed.allora.testo || frase };
      nota = "Per privacy soldi, salute ed email non vanno ai bot del Mac: ho impostato un avviso diretto su WhatsApp e Notifiche.";
    }
    const v = validaRegola({ ...parsed, id: crypto.randomUUID(), attiva: true });
    if (!v.ok) return NextResponse.json({ error: `Regola incompleta: ${v.errore}` }, { status: 422 });
    return NextResponse.json({ ok: true, regola: v.regola, ...(nota ? { nota } : {}) });
  } catch (error) {
    console.error("POST /api/automazioni/crea fallita:", error?.message || error);
    return NextResponse.json({ error: "Non sono riuscito a creare la regola — riprova." }, { status: 500 });
  }
}
