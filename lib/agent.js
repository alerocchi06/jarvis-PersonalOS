// Il cervello che risponde alle domande — barra, Telegram, voce: sempre attivo.
// Ogni domanda viene assegnata a un agente (lib/agenti/, scelta per parole,
// senza chiamate al modello) che legge i dati con strumenti di SOLA LETTURA,
// a più passi. Chi può, usa un'AI gratuita; altrimenti Claude, con un tetto
// mensile; oltre il tetto, il modo classico di lib/memory.js.
//
// "registra" NON è fra gli strumenti: una domanda non deve scrivere niente.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { allAgentTools } from "@/lib/agentTools";
import { searchWithGroq } from "@/lib/groqSearch";
import { streamAnswer } from "@/lib/memory";
import { runAgentLoop } from "@/lib/agentLoop";
import { runOpenAiAgentLoop } from "@/lib/openaiAgentLoop";
import { AGENTS, AGENTI_SOLO_ANTHROPIC, routeQuestion, freeLlmChain, puoUsareGratis } from "@/lib/agents";
import { looksFinancial, looksSensitive, redactFinancial, MONEY_TOOLS } from "@/lib/finanza";
import { estimateCost } from "@/lib/apiCost";
import { getTodayKey, formatLocal, inizioGiorno } from "@/lib/date";
import { WEEKDAY_LABELS, weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { readApiSpendSince, recordApiCall, recordAgentRun } from "@/lib/store";
import { MODELLO_SONNET, modelloClaudePerAgente } from "./modelliClaude.js";

const DEFAULT_MODEL = MODELLO_SONNET;
const MAX_STEPS = 5;
// Tetto mensile in dollari (stima) per questa modalità. Oltre, si torna al
// modo classico (lib/memory.js) invece di continuare a spendere.
export const AGENT_MONTHLY_USD_CAP = 2;

// Solo gli strumenti del ruolo scelto: meno strumenti = meno token a ogni giro.
function toolsFor(agent, ctx) {
  return allAgentTools(ctx).filter((t) => agent.tools.includes(t.name));
}

function systemPrompt(agent, { voce = false } = {}) {
  const today = getTodayKey();
  const stileVoce = voce
    ? "\nQuesta risposta verrà letta AD ALTA VOCE: parla come Jarvis al telefono, in italiano naturale, asciutto e diretto (1-3 frasi brevi). Zero preamboli inutili ('Certamente', 'Dalle tue spese risulta che'), niente elenchi lunghi, parentesi, simboli (•, →, /, |) o sigle: scrivi sempre le unità per esteso (calorie, grammi, chili, euro, ore) e vai subito al dato che conta."
    : "";
  return `Sei Jarvis, l'assistente personale dell'utente, in italiano. ${agent.ruolo} Usa gli strumenti per leggere i dati: chiedi solo quelli che servono, non tutti.
Oggi è ${today} (${WEEKDAY_LABELS[weekdayKeyFromDateKey(today)]}).
Gli orari che dici all'utente sono sempre quelli locali (campi *_locale), mai quelli in UTC. Di' da dove viene l'informazione in parole semplici (per esempio "dal calendario", "dalle tue spese"), MAI con nomi di campi, strumenti o dati tecnici (niente "campo next", "strumento sport"). Se non trovi il dato che ti serve, dillo chiaramente: non inventare mai un'informazione che non c'è.
Rispondi in modo diretto, in testo semplice senza markdown (niente asterischi, trattini elenco con asterisco, cancelletti, tabelle): la risposta viene mostrata così com'è, in una barra dell'app o in un messaggio Telegram.${stileVoce}`;
}

function monthStartISO() {
  const key = getTodayKey();
  return inizioGiorno(`${key.slice(0, 8)}01`);
}

// true = si può usare la modalità a più passi; false = tetto mensile
// raggiunto (o lettura del registro fallita: nel dubbio non si spende).
export async function agentAllowed() {
  try {
    return (await readApiSpendSince(["agente"], monthStartISO())) < AGENT_MONTHLY_USD_CAP;
  } catch (error) {
    console.error("tetto agente non verificabile:", error);
    return false;
  }
}

// Prova IN CASCATA tutti i servizi AI gratuiti configurati (Groq → Nemotron 3 su OpenRouter / NVIDIA NIM → Gemini) per gli agenti
// non sensibili. Solo se falliscono TUTTI i gratuiti si ripiega su Claude.
async function tryFree(agent, question, onEvent, ctx, { voce = false } = {}) {
  // Soldi e salute non escono mai verso un servizio gratuito: né nella domanda né nel contesto.
  if (!puoUsareGratis(agent, question, looksSensitive)) return null;
  const catena = freeLlmChain(process.env);
  if (!catena.length) return null;
  const candidati = agent.webSearch ? catena.filter((c) => c.provider === "groq") : catena;
  if (!candidati.length) return null;

  for (const cfg of candidati) {
    const usage = {};
    try {
      const client = new OpenAI({
        apiKey: cfg.apiKey,
        baseURL: cfg.baseURL,
        timeout: 12000,
        maxRetries: 0,
        ...(cfg.defaultHeaders ? { defaultHeaders: cfg.defaultHeaders } : {}),
      });
      let out = "";
      if (agent.webSearch) {
        const found = await searchWithGroq({ client, model: cfg.model, system: systemPrompt(agent, { voce }), user: question, maxTokens: 1200 });
        out = found.text;
        usage.inputTokens = found.usage.inputTokens;
        usage.outputTokens = found.usage.outputTokens;
        usage.searches = found.searches;
        usage.tools = ["ricerca_web"];
        onEvent?.({ type: "strumenti", nomi: ["ricerca_web"] });
      } else {
        for await (const chunk of runOpenAiAgentLoop({ client, model: cfg.model, system: systemPrompt(agent, { voce }), question, tools: toolsFor(agent, ctx).filter((t) => !MONEY_TOOLS.includes(t.name)).map((t) => ({ ...t, run: async (a) => redactFinancial(await t.run(a)) })), maxSteps: MAX_STEPS, usage, onEvent, deadline: Date.now() + 20000 })) out += chunk;
      }
      out = out.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      if (!out || out === "Il modello non ha restituito una risposta.") continue;
      // Costo zero, ma si registra comunque: serve a vedere quanto lavoro fa.
      recordApiCall({ kind: `agente-gratis:${cfg.provider}`, inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0, webSearches: usage.searches || 0, costUsd: 0 }).catch(() => {});
      return { text: out, usage, provider: cfg.provider };
    } catch (error) {
      console.error(`AI gratuita (${cfg.provider}) non disponibile, provo la prossima:`, error?.message || error);
    }
  }
  return null;
}

// L'agente che risponderà a questa domanda: quello chiesto esplicitamente
// (es. "/finanze ..." su Telegram) oppure quello scelto per parole.
export function pickAgent(question, agentId = null) {
  return AGENTS[agentId && Object.hasOwn(AGENTS, agentId) ? agentId : routeQuestion(question)];
}

export async function* streamAgentAnswer(question, { agentId = null, onEvent = null, ctx = { proposals: [] }, context = "", soloGratis = false, voce = false } = {}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const agent = pickAgent(question, agentId);
  // L'ora di Roma, non quella UTC: a mezzanotte l'UTC è ancora "ieri" e i modelli
  // sbagliavano "domani" di un giorno.
  // `context`: gli ultimi scambi della conversazione, già filtrati per privacy (lib/conversation.js).
  const q = `${context}Adesso (ora di Roma): ${formatLocal(new Date().toISOString())}\n\nDomanda: ${question}`;
  const started = Date.now();
  // Una riga nel registro per ogni risposta: cosa ha fatto questo agente.
  const log = (provider, usage = {}, { ok = true, costUsd = 0 } = {}) =>
    recordAgentRun({
      agent: agent.id, question, tools: usage.tools || [], provider,
      inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0,
      costUsd, durationMs: Date.now() - started, ok,
    }).catch(() => {});

  onEvent?.({ type: "agente", id: agent.id, nome: agent.nome, icona: agent.icona, gratis: agent.gratis && !AGENTI_SOLO_ANTHROPIC.includes(agent.id) });
  const free = await tryFree(agent, q, onEvent, ctx, { voce });
  if (free) {
    onEvent?.({ type: "provider", provider: free.provider });
    log(free.provider, free.usage);
    yield free.text;
    return;
  }

  // Nella squadra (più agenti in parallelo) non si ripiega su Claude: costerebbe quattro volte. Chi non riesce salta il turno.
  if (soloGratis) { log("groq", {}, { ok: false }); return; }

  // La ricerca sul web non ha un ripiego a pagamento: meglio dirlo.
  if (agent.webSearch) {
    log("groq", {}, { ok: false });
    yield "Non riesco a cercare sul web in questo momento (serve la ricerca gratuita di Groq). Riprova tra poco.";
    return;
  }

  // Claude con strumenti, sotto il tetto mensile; oltre, il modo classico.
  if (!apiKey || !(await agentAllowed())) {
    onEvent?.({ type: "provider", provider: "classico" });
    log("classico");
    yield* streamAnswer(question);
    return;
  }
  const usage = {};
  const model = process.env.ANTHROPIC_MODEL || modelloClaudePerAgente(agent.id) || DEFAULT_MODEL;
  let ok = true;
  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    onEvent?.({ type: "provider", provider: "claude" });
    yield* runAgentLoop({ client, model, system: systemPrompt(agent, { voce }), question: q, tools: toolsFor(agent, ctx), maxSteps: MAX_STEPS, maxTokens: voce ? 400 : 1200, usage, onEvent });
  } catch (error) {
    ok = false;
    console.error("agente fallito:", error);
    yield "Non sono riuscito a rispondere — riprova tra poco.";
  } finally {
    if (usage.steps) {
      const costUsd = estimateCost({ ...usage, model });
      recordApiCall({ kind: "agente", inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0, costUsd }).catch(() => {});
      log("claude", usage, { ok, costUsd });
    } else if (!ok) {
      log("claude", usage, { ok: false });
    }
  }
}
