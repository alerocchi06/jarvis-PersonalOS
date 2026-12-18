// La memoria breve della conversazione nella Modalità Jarvis: gli ultimi
// scambi, così "e domani?" o "e lui?" hanno senso. Pura, senza rete.
//
// REGOLA DI PRIVACY: a un agente gratuito (che manda tutto a un servizio
// esterno) arrivano SOLO gli scambi avuti con agenti gratuiti. Quello che si è
// detto a Finanze, Salute, Persone... non esce mai verso un servizio gratuito,
// nemmeno come "contesto" di una domanda innocua.
import { AGENTS, AGENTI_SOLO_ANTHROPIC, routeQuestion, touchesFinance } from "./agents.js";
import { looksSensitive } from "./finanza.js";

export const MAX_TURNS = 6;
const MAX_Q = 200;
export const MAX_A = 700;

// Quello che arriva dal browser non si fida: forma, lunghezza e agente noto.
export function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const t of raw) {
    if (!t || typeof t.q !== "string" || typeof t.a !== "string" || typeof t.agente !== "string") continue;
    if (!Object.hasOwn(AGENTS, t.agente)) continue;
    out.push({ q: t.q.trim().slice(0, MAX_Q), a: t.a.trim().slice(0, MAX_A), agente: t.agente });
  }
  return out.slice(-MAX_TURNS);
}

// Gli scambi che l'agente può vedere.
const puoUscire = (id) => AGENTS[id].gratis === true && !AGENTI_SOLO_ANTHROPIC.includes(id);

export function visibleHistory(agent, history) {
  return puoUscire(agent.id) ? history.filter((t) => puoUscire(t.agente) && !looksSensitive(`${t.q} ${t.a}`)) : history;
}

export function historyContext(agent, history) {
  const turns = visibleHistory(agent, history);
  if (!turns.length) return "";
  return `Conversazione finora (dal più vecchio):\n${turns.map((t) => `Utente: ${t.q}\nJarvis: ${t.a}`).join("\n")}\n\n`;
}

// "e domani?", "anche lui?", "spiegami meglio", "approfondisci": una frase breve
// che continua il discorso non ha parole proprie per essere assegnata a un agente — resta con l'ultimo.
const CONTINUA = /^(e|anche|pure|poi|ma|invece|quindi|allora|perch[eé]|cio[eè]|spiegami|approfondisci|riassumi|ripeti|dimmi di pi[uù]|in che senso|fai un esempio)(?=$|[\s,;:?.!])|\b(lui|lei|loro|quello|quella|quelli|quelle|questo|questa|questi)\b/i;

export function routeWithHistory(question, history, routeFn) {
  const routed = routeFn(question);
  if (routed !== "generale" || !history.length) return routed;
  const last = history[history.length - 1].agente;
  const words = question.trim().split(/\s+/).filter(Boolean).length;
  if (last === "operativo" || last === "generale") return routed;
  return words <= 6 && CONTINUA.test(question.trim()) ? last : routed;
}

// Quale agente risponde in Modalità Jarvis. `forced` è l'agente scelto dall'utente
// toccando una stanza; `isQuestion` dice se la frase è una domanda (altrimenti
// è un ordine: tocca all'Esecutore).
//  • La scelta dell'utente vale, ma la PRIVACY vince: se l'agente scelto è
//    gratuito e la frase nomina soldi, salute, persone o memoria, risponde
//    l'agente privato giusto — non si manda a un servizio esterno quello che
//    parla di dati privati, qualunque stanza sia stata toccata.
export function chooseAgent({ text, isQuestion, history = [], forced = null }) {
  if (forced && Object.hasOwn(AGENTS, forced)) {
    // La scelta dell'utente vale, ma se l'agente scelto è gratuito e la frase nomina davvero
    // qualcosa di privato, risponde l'agente privato giusto (o il Generale).
    if (AGENTS[forced].gratis && touchesFinance(text)) return routeQuestion(text);
    return forced;
  }
  if (!isQuestion) return "operativo";
  return routeWithHistory(text, history, routeQuestion);
}
