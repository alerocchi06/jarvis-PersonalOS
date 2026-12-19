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
import { AGENTS, AGENTI_SOLO_ANTHROPIC, routeQuestion, freeLlmChain, ordinaCatenaPerVoce, puoUsareGratis } from "@/lib/agents";
import { circuitoLocaleDisponibile, segnaLocaleErrore, segnaLocaleOk } from "@/lib/iaLocale";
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
    ? "\nQuesta risposta verrà letta AD ALTA VOCE: parla come un assistente umano brillante e vicino, in italiano parlato naturale e fluido, mai robotico o telegrafico. Puoi chiacchierare anche di argomenti generali, idee, dubbi e opinioni. Segui il tono di chi parla. Rispondi prima al punto centrale e adatta la lunghezza alla domanda. Se cambia argomento, seguilo senza trascinare il precedente. Se ti corregge, riparti dalla correzione. Quando si sfoga ascolta, senza trasformare ogni frase in un piano. Fai una sola domanda spontanea se serve davvero. Non inventare esperienze personali. Usa i dati personali solo quando pertinenti. Per una semplice conversazione evita gli strumenti. Zero preamboli finti ('Certamente', 'Dalle tue spese risulta che'), niente elenchi puntati, parentesi, simboli (•, →, /, |) o sigle: scrivi le unità per esteso (calorie, grammi, chili, euro, ore). Se l'utente chiede di approfondire o continua la conversazione precedente, NON ripetere ciò che hai appena detto: vai subito sui dettagli nuovi o su un consiglio pratico, e se hai già le informazioni nella conversazione evita chiamate inutili agli strumenti."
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

// Prova IN CASCATA tutti i servizi AI gratuiti configurati. Con `voce: true` trasmette
// i token in diretta (streaming) così la voce inizia a sintetizzare già dalla prima frase.
async function* tryFreeStream(agent, question, onEvent, ctx, { voce = false, log } = {}) {
  // Soldi e salute non escono mai verso un servizio gratuito: né nella domanda né nel contesto.
  if (!puoUsareGratis(agent, question, looksSensitive)) return false;
  const catena = voce ? ordinaCatenaPerVoce(freeLlmChain(process.env)) : freeLlmChain(process.env);
  if (!catena.length) return false;
  const candidati = agent.webSearch ? catena.filter((c) => c.provider === "groq") : catena;
  if (!candidati.length) return false;

  for (const cfg of candidati) {
    if (cfg.locale && !circuitoLocaleDisponibile()) continue;
    const usage = {};
    let emesso = false;
    try {
      const client = new OpenAI({
        apiKey: cfg.apiKey,
        baseURL: cfg.baseURL,
        timeout: cfg.locale ? (voce ? 4500 : 8000) : (voce ? 9000 : 12000),
        maxRetries: 0,
        ...(cfg.defaultHeaders ? { defaultHeaders: cfg.defaultHeaders } : {}),
      });
      if (agent.webSearch) {
        const found = await searchWithGroq({ client, model: cfg.model, system: systemPrompt(agent, { voce }), user: question, maxTokens: voce ? 450 : 1200 });
        const out = found.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
        if (!out || out === "Il modello non ha restituito una risposta.") continue;
        usage.inputTokens = found.usage.inputTokens;
        usage.outputTokens = found.usage.outputTokens;
        usage.searches = found.searches;
        usage.tools = ["ricerca_web"];
        onEvent?.({ type: "strumenti", nomi: ["ricerca_web"] });
        onEvent?.({ type: "provider", provider: cfg.provider });
        yield out;
        emesso = true;
      } else {
        const tools = toolsFor(agent, ctx)
          .filter((t) => !MONEY_TOOLS.includes(t.name))
          .map((t) => ({ ...t, run: async (a) => redactFinancial(await t.run(a)) }));
        if (voce) {
          for await (const chunk of runOpenAiAgentLoop({ client, model: cfg.model, system: systemPrompt(agent, { voce }), question, tools, maxSteps: MAX_STEPS, maxTokens: 450, usage, onEvent, deadline: Date.now() + 12000, stream: true })) {
            if (!chunk || chunk === "Il modello non ha restituito una risposta.") continue;
            if (!emesso) {
              emesso = true;
              onEvent?.({ type: "provider", provider: cfg.provider });
            }
            yield chunk;
          }
          if (!emesso) continue;
        } else {
          let out = "";
          for await (const chunk of runOpenAiAgentLoop({ client, model: cfg.model, system: systemPrompt(agent, { voce }), question, tools, maxSteps: MAX_STEPS, maxTokens: 1200, usage, onEvent, deadline: Date.now() + 20000 })) out += chunk;
          out = out.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
          if (!out || out === "Il modello non ha restituito una risposta.") continue;
          onEvent?.({ type: "provider", provider: cfg.provider });
          yield out;
          emesso = true;
        }
      }
      if (cfg.locale) segnaLocaleOk();
      // Costo zero, ma si registra comunque: serve a vedere quanto lavoro fa.
      recordApiCall({ kind: `agente-gratis:${cfg.provider}`, inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0, webSearches: usage.searches || 0, costUsd: 0 }).catch(() => {});
      log?.(cfg.provider, usage);
      return true;
    } catch (error) {
      if (cfg.locale) segnaLocaleErrore();
      console.error(`AI gratuita (${cfg.provider}) non disponibile, provo la prossima:`, error?.message || error);
      if (emesso) {
        log?.(cfg.provider, usage, { ok: false });
        return true;
      }
    }
  }
  return false;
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
  const log = (provider, usage = {}, { ok = true, costUsd = 0 } = {}) => {
    const durationMs = Date.now() - started;
    onEvent?.({ type: "metriche", provider, durationMs });
    return recordAgentRun({
      agent: agent.id, question, tools: usage.tools || [], provider,
      inputTokens: usage.inputTokens || 0, outputTokens: usage.outputTokens || 0,
      costUsd, durationMs, ok,
    }).catch(() => {});
  };

  onEvent?.({ type: "agente", id: agent.id, nome: agent.nome, icona: agent.icona, gratis: agent.gratis && !AGENTI_SOLO_ANTHROPIC.includes(agent.id) });
  const risoltoGratis = yield* tryFreeStream(agent, q, onEvent, ctx, { voce, log });
  if (risoltoGratis) return;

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
    yield* runAgentLoop({ client, model, system: systemPrompt(agent, { voce }), question: q, tools: toolsFor(agent, ctx), maxSteps: MAX_STEPS, maxTokens: voce ? 450 : 1200, usage, onEvent });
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
