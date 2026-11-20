// Gli agenti di Jarvis: l'elenco, la scelta per parole e la configurazione
// dell'AI gratuita. Ogni agente è un file in lib/agenti/ (vedi README.md lì).
// Nessuna rete e nessun modello qui dentro: scegliere l'agente è una regola
// sulle parole della domanda, senza chiamate (che costerebbero).
//
// REGOLA DI PRIVACY (aggiornata l'8 nov 2026): l'AI gratuita (Groq) è la strada normale, MA soldi e salute restano sempre su Claude,
// e anche la posta, i lavori complessi (Generale con i suoi strumenti, Esecutore, classificare le catture). Vedi AGENTI_SOLO_ANTHROPIC
// e puoUsareGratis più sotto; lib/finanza.js riconosce frasi e dati di soldi e di salute anche quando capitano altrove.
import pianificatore from "./agenti/pianificatore.js";
import finanze from "./agenti/finanze.js";
import salute from "./agenti/salute.js";
import persone from "./agenti/persone.js";
import posta from "./agenti/posta.js";
import universita from "./agenti/universita.js";
import interessi from "./agenti/interessi.js";
import sport from "./agenti/sport.js";
import ricerca from "./agenti/ricerca.js";
import operativo from "./agenti/operativo.js";
import generale from "./agenti/generale.js";
import { looksFinancial } from "./finanza.js";

// L'ordine conta solo a parità di priorità. "generale" va sempre per ultimo.
export const AGENT_LIST = [ricerca, sport, pianificatore, finanze, salute, persone, universita, interessi, posta, operativo, generale];
export const AGENTS = Object.fromEntries(AGENT_LIST.map((a) => [a.id, a]));

// Gli agenti coi dati personali: se una domanda ne tocca due (o uno più i soldi), risponde il Generale.
const PERSONALI = ["salute", "persone", "universita", "interessi", "posta"];

// Restituisce l'id di un agente. Nel dubbio: "generale" (che è su Claude).
//  • Le parole di tempo generiche ("oggi", "domani") perdono contro ogni altro agente.
//  • Se i soldi toccano un altro dato personale, risponde il Generale; i soldi da soli, Finanze.
//  • Fra più agenti gratuiti vince la priorità più alta; a parità, il primo dell'elenco.
export function routeQuestion(text, agents = AGENT_LIST) {
  const q = String(text || "");
  const forti = agents.filter((a) => a.trigger && a.trigger.test(q));
  const deboli = agents.filter((a) => a.triggerDebole && a.triggerDebole.test(q));
  const matches = forti.length ? forti : deboli;
  if (matches.length === 0) return "generale";
  const personali = matches.filter((a) => PERSONALI.includes(a.id));
  const soldi = matches.filter((a) => !a.gratis);
  if (soldi.length > 1 || (soldi.length === 1 && personali.length)) return "generale";
  if (soldi.length === 1) return soldi[0].id;
  if (personali.length > 1) return "generale";
  return matches.slice().sort((a, b) => b.priorita - a.priorita)[0].id;
}

// Vero se la frase parla di soldi (o ha cifre in euro): niente servizi gratuiti.
export function touchesFinance(text) {
  return looksFinancial(text);
}

// REGOLA DELL'8 NOV 2026 (decisa con l'utente): l'AI gratuita è la strada normale; Anthropic solo per i lavori complessi e per i dati
// sensibili (soldi e salute, ma anche la posta, che ha di tutto dentro). Questi agenti restano QUINDI sempre su Anthropic, anche se nel
// loro file c'è gratis: true (quel flag serve all'instradamento per parole: non va toccato):
//   salute (i dati del corpo), posta (le email), operativo (esegue azioni: deve essere affidabile), finanze e generale (già gratis: false).
export const AGENTI_SOLO_ANTHROPIC = ["salute", "posta", "operativo"];

// Vero se questo agente, per questa domanda, può usare un'AI gratuita: lo permette l'agente, non è tra quelli solo-Anthropic e la
// domanda non parla di soldi o di salute (guardia a parole: lib/finanza.js).
export function puoUsareGratis(agent, question, sensibile) {
  return Boolean(agent?.gratis) && !AGENTI_SOLO_ANTHROPIC.includes(agent.id) && !sensibile(question);
}

// Configurazione dell'AI gratuita dalle variabili d'ambiente — o null se
// nessuna chiave c'è (allora tutto resta su Claude, come prima). I nomi dei
// modelli sono predefiniti che cambiano nel tempo: si possono sostituire con
// FREE_LLM_MODEL senza toccare il codice.
const PROVIDERS = {
  groq: { baseURL: "https://api.groq.com/openai/v1", keyVar: "GROQ_API_KEY", model: "openai/gpt-oss-120b" },
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", keyVar: "GEMINI_API_KEY", model: "gemini-2.5-flash" },
};

export function freeLlmConfig(env) {
  const wanted = env.FREE_LLM_PROVIDER && PROVIDERS[env.FREE_LLM_PROVIDER] ? [env.FREE_LLM_PROVIDER] : Object.keys(PROVIDERS);
  for (const name of wanted) {
    const p = PROVIDERS[name];
    const apiKey = env[p.keyVar];
    if (apiKey) return { provider: name, baseURL: p.baseURL, apiKey, model: env.FREE_LLM_MODEL || p.model };
  }
  return null;
}
