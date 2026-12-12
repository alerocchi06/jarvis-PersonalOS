// La squadra: una domanda che attraversa più mondi ("cosa ho domani e che tempo farà?",
// "organizzami il weekend") non va a un solo agente: la prendono i due-quattro agenti
// giusti IN PARALLELO, ognuno per la sua parte, e Jarvis ne fa una risposta sola.
// Qui sta solo la scelta di chi partecipa (pura, senza rete); l'esecuzione è in
// lib/squadraRun.js. Soldi, salute e posta restano fuori: non possono andare all'AI
// gratuita della squadra e seguono l'agente giusto su Claude.
import { AGENT_LIST, AGENTI_SOLO_ANTHROPIC } from "./agents.js";
import { looksSensitive } from "./finanza.js";

const NON_IN_SQUADRA = new Set(["generale", "operativo", "finanze", ...AGENTI_SOLO_ANTHROPIC]);
const ORGANIZZA = /\b(organizz\w*|pianific\w*|prepar\w*|programm\w*)\b[^.?!]*\b(weekend|week-end|fine settimana|settimana|giornata|serata|viaggio|gita|domani|sabato|domenica)\b/i;
export const MAX_SQUADRA = 4;

export function squadraPer(text, agents = AGENT_LIST) {
  const q = String(text || "");
  if (!q.trim() || looksSensitive(q)) return null;
  // Se la frase tocca un agente solo-Anthropic (Finanze, Salute, Posta, Esecutore), non è roba da squadra gratuita
  const soloAnthropic = (a) => !a.gratis || AGENTI_SOLO_ANTHROPIC.includes(a.id);
  if (agents.some((a) => soloAnthropic(a) && a.id !== "generale" && a.trigger && a.trigger.test(q))) return null;
  const candidati = agents.filter((a) => !NON_IN_SQUADRA.has(a.id) && a.gratis);
  const forti = candidati.filter((a) => a.trigger && a.trigger.test(q));
  const deboli = candidati.filter((a) => !forti.includes(a) && a.triggerDebole && a.triggerDebole.test(q));
  let team = [...forti, ...(forti.length ? deboli : [])];
  // "organizzami il weekend": agenda + meteo e ricerca, anche se le parole non le nominano
  if (ORGANIZZA.test(q)) for (const id of ["pianificatore", "ricerca"]) if (!team.some((a) => a.id === id)) { const a = candidati.find((x) => x.id === id); if (a) team.push(a); }
  team = [...new Map(team.map((a) => [a.id, a])).values()].sort((a, b) => b.priorita - a.priorita).slice(0, MAX_SQUADRA);
  return team.length >= 2 ? team.map((a) => a.id) : null;
}
