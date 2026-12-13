// Le tre chiamate al modello della ricerca approfondita (lib/ricercaApprofondita.js): fare il piano, cercare UN passo sul web
// e scrivere il rapporto. Stesso schema di lib/research.js (Claude con lo strumento web_search, costo registrato).
// Partono solo da un gesto tuo (avvii la ricerca o premi "Continua adesso") — mai da sole.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { freeLlmChain } from "@/lib/agents";
import { looksSensitive } from "@/lib/finanza";
import { searchWithGroq } from "@/lib/groqSearch";
import { chiediGratis } from "@/lib/iaGratis";
import { getTimezone } from "@/lib/date";
import { recordApiCall } from "@/lib/store";
import { estimateCost } from "@/lib/apiCost";
import { sanificaPiano, sanificaPasso, sanificaRapporto } from "@/lib/ricercaApprofondita";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;

const estraiJson = (raw) => {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a === -1 || b < a) return null;
  try { return JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
};
const oggi = () => new Date().toLocaleDateString("it-IT", { timeZone: getTimezone(), weekday: "long", day: "numeric", month: "long", year: "numeric" });

// libero: l'obiettivo della ricerca non parla di soldi né di salute (regola dell'8 nov 2026) → si prova PRIMA l'AI gratuita (Groq:
// ricerca web integrata per i passi); se non risponde o non dà un JSON utilizzabile, si ripiega su Anthropic.
async function chiediGratisJson({ kind, system, utente, web, maxTokens }) {
  if (web) {
    const cfg = freeLlmChain(process.env).find((c) => c.provider === "groq");
    if (!cfg) return null;
    try {
      const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 45000, maxRetries: 0 });
      const trovato = await searchWithGroq({ client, model: cfg.model, system, user: utente, maxTokens, appendSources: false });
      recordApiCall({ kind: `${kind}-gratis:groq`, inputTokens: trovato.usage.inputTokens, outputTokens: trovato.usage.outputTokens, webSearches: trovato.searches, costUsd: 0 }).catch(() => {});
      return estraiJson(trovato.text || "");
    } catch (error) {
      console.error(`${kind}: ricerca gratuita non disponibile, ripiego su Anthropic:`, error?.message || error);
      return null;
    }
  }
  const testo = await chiediGratis({ compito: kind, system, user: utente, maxTokens, timeoutMs: 30000 });
  return testo ? estraiJson(testo) : null;
}

// Prima il gratuito (se libero) e, se non dà un risultato UTILIZZABILE (sanifica lo boccia), Anthropic. sanifica = la funzione che
// ripulisce e valida la risposta: restituisce null quando non va bene.
async function chiediConRipiego(args, sanifica) {
  if (args.libero) {
    const gratis = sanifica(await chiediGratisJson(args));
    if (gratis) return gratis;
  }
  return sanifica(await chiedi(args));
}

async function chiedi({ kind, system, utente, web = false, maxTokens = 1024 }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    max_tokens: maxTokens,
    ...senzaPensiero(process.env.ANTHROPIC_MODEL || DEFAULT_MODEL),
    system,
    messages: [{ role: "user", content: utente }],
    ...(web ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}),
  });
  const input = response.usage?.input_tokens || 0, output = response.usage?.output_tokens || 0, ricerche = response.usage?.server_tool_use?.web_search_requests || 0;
  recordApiCall({ kind, inputTokens: input, outputTokens: output, webSearches: ricerche, costUsd: estimateCost({ inputTokens: input, outputTokens: output, webSearches: ricerche }) }).catch(() => {});
  return estraiJson(response.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
}

// 1) Il piano: da 3 a 5 domande concrete, ognuna con una risposta che si trova sul web.
export async function creaPiano(obiettivo) {
  return chiediConRipiego({
    libero: !looksSensitive(obiettivo),
    kind: "ricerca-piano",
    system: `Aiuti a portare a termine una pratica o una scelta cercando informazioni sul web. Oggi è ${oggi()}. Scomponi la richiesta dell'utente in 3–5 DOMANDE CONCRETE, in ordine, ognuna con una risposta che si può trovare davvero con una ricerca web (opzioni disponibili, prezzi, orari, dove, come si prenota, contatti). Non fare domande all'utente e non inventare dati. Rispondi SOLO con JSON: {"passi": ["domanda 1", "domanda 2", ...]}. Domande brevi, in italiano.`,
    utente: `Richiesta: "${String(obiettivo).slice(0, 240)}"`,
    maxTokens: 500,
  }, sanificaPiano);
}

// 2) Un passo: cerca sul web e risponde a UNA domanda, con eventuali contatti letti davvero.
export async function eseguiPasso(obiettivo, domanda) {
  return chiediConRipiego({
    libero: !looksSensitive(obiettivo),
    kind: "ricerca-passo",
    web: true,
    maxTokens: 1100,
    system: `Cerchi sul web per rispondere a UNA domanda che fa parte di una pratica più grande. Oggi è ${oggi()}. Rispondi SOLO con JSON: {"sintesi": "1-3 frasi con la risposta", "opzioni": ["al massimo 4 opzioni concrete con un dettaglio utile (dove, quanto, quando)"], "telefono": "numero di telefono del posto principale, SOLO se l'hai letto in una pagina, altrimenti null", "sito": "https://… la pagina più utile per prenotare o saperne di più, altrimenti null", "email": "indirizzo email, SOLO se letto in una pagina, altrimenti null", "luogo": "il nome del posto a cui appartengono telefono, sito ed email (UNO solo: se sono di posti diversi, scegli il migliore e dai i contatti di quello)"}. Regole: niente dati inventati — ogni prezzo, orario, telefono, sito o email deve venire da una pagina letta davvero; se non trovi niente di specifico dillo in "sintesi" e lascia il resto vuoto. In italiano, breve e diretto.`,
    utente: `Pratica: "${String(obiettivo).slice(0, 240)}"\nDomanda di questo passo: "${String(domanda).slice(0, 200)}"`,
  }, sanificaPasso);
}

// 3) Il rapporto finale: una sintesi dei passi fatti, con cosa fare adesso.
export async function scriviRapporto(obiettivo, passi) {
  const materiale = passi.map((p) => `- ${p.domanda}\n  ${p.risultato ? `${p.risultato.sintesi} ${p.risultato.opzioni.join(" | ")}` : "(non riuscito)"}`).join("\n");
  return chiediConRipiego({
    libero: !looksSensitive(obiettivo),
    kind: "ricerca-rapporto",
    maxTokens: 700,
    system: `Hai fatto una ricerca a passi per l'utente. Scrivi il rapporto finale usando SOLO quello che hanno trovato i passi (non aggiungere fatti nuovi). Rispondi SOLO con JSON: {"sintesi": "2-4 frasi: cosa conviene e perché", "consigli": ["al massimo 5 cose da fare adesso, in ordine, concrete (es. chiama al mattino, porta la tessera)"]}. In italiano, come diresti a un amico. Non dire che hai prenotato o inviato qualcosa: non l'hai fatto, l'ultimo passo lo fa l'utente.`,
    utente: `Pratica: "${String(obiettivo).slice(0, 240)}"\n\nRisultati dei passi:\n${materiale}`,
  }, sanificaRapporto);
}
