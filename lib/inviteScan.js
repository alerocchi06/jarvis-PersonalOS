import Anthropic from "@anthropic-ai/sdk";
import { getTodayKey } from "@/lib/date";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

function systemPrompt() {
  return `Sei un assistente che legge la foto di un invito (compleanno, matrimonio, evento, festa) e ne estrae i dati per creare un appuntamento in calendario. Oggi è ${getTodayKey()} (AAAA-MM-GG) — usalo per dedurre l'anno quando l'invito indica solo giorno e mese.

Rispondi SOLO con un oggetto JSON in questa forma esatta:
{
  "title": "titolo breve dell'evento, es. \\"Compleanno di Marco\\"",
  "date": "AAAA-MM-GG",
  "time": "HH:MM in 24 ore, o null se l'invito non indica un orario",
  "location": "luogo per esteso così come scritto sull'invito, o null se non indicato"
}

Se l'immagine non sembra un invito o non riesci a leggere una data, rispondi con {"title": null, "date": null, "time": null, "location": null}.`;
}

// Foto di un invito (item 42) → una bozza di appuntamento, mai creato in
// automatico: chi chiama questa funzione mostra la bozza e lascia
// confermare o correggere prima di scrivere davvero in calendario (vedi
// app/api/calendar/scan/route.js).
export async function extractEventFromInvite(images) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const content = [
      ...images.map(({ base64Image, mediaType }) => ({
        type: "image",
        source: { type: "base64", media_type: mediaType, data: base64Image },
      })),
      { type: "text", text: "Leggi questo invito secondo lo schema JSON indicato." },
    ];
    const response = await client.messages.create({
      model,
      max_tokens: 1024,
      ...senzaPensiero(model),
      system: systemPrompt(),
      messages: [{ role: "user", content }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = extractJson(text);
    if (!parsed || typeof parsed.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
      console.error("invito: risposta del modello non valida. stop_reason:", response.stop_reason, "testo:", text.slice(0, 500));
      return null;
    }
    return {
      title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : "Evento",
      date: parsed.date,
      time: typeof parsed.time === "string" && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : null,
      location: typeof parsed.location === "string" && parsed.location.trim() ? parsed.location.trim() : null,
    };
  } catch (error) {
    console.error("invito: lettura foto fallita:", error);
    return null;
  }
}
