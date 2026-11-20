// Le domande proposte quando tocchi una stanza: prima quelle di esempio
// dell'agente (lib/agenti/*.js), poi — se ci sono — le ultime due cose che gli
// hai già chiesto davvero (dal registro), così i suggerimenti si adattano a te.
// Pura, senza rete.
import { AGENTS } from "./agents.js";

const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "");

// `recent`: righe del registro [{ agent, question }], dalla più recente.
export function suggestionsFor(agentId, recent = [], { max = 5 } = {}) {
  if (!Object.hasOwn(AGENTS, agentId)) return [];
  const base = AGENTS[agentId].suggerimenti || [];
  const seen = new Set(base.map(norm));
  const mine = [];
  for (const r of recent) {
    if (r.agent !== agentId || typeof r.question !== "string") continue;
    const q = r.question.trim();
    if (q.length < 6 || q.length > 90 || seen.has(norm(q))) continue;
    seen.add(norm(q));
    mine.push(q);
    if (mine.length === 2) break;
  }
  return [...base.slice(0, Math.max(1, max - mine.length)), ...mine].slice(0, max);
}

// Le proposte generiche, quando non hai scelto nessuna stanza.
export const GENERIC_SUGGESTIONS = ["Cosa ho in agenda domani?", "Quando gioca la mia squadra?", "Quanto ho speso questo mese?", "Quando aprono i biglietti della prossima in casa?", "Segna 12 euro di caffè"];

// Le proposte che cambiano con l'ora (10 nov 2026), come la Home: a pranzo e a cena si parla di cibo, nel pomeriggio di quello che
// resta, la sera di com'è andata e di domani. `fase`: il momento di lib/homeFase.js (mattina, pranzo, pomeriggio, cena, notte).
// Pura: la fase la sceglie chi chiama. Una fase sconosciuta dà le proposte generiche.
const PER_ORA = {
  mattina: ["Cosa ho in agenda oggi?", "Quali task ho oggi?", "Quanto ho speso questo mese?", "Quando gioca la mia squadra?", "Segna 12 euro di caffè"],
  pranzo: ["Cosa mangio a pranzo?", "Quante calorie mi restano oggi?", "Cosa ho in agenda oggi?", "Quali task mi restano oggi?", "Segna 12 euro di pranzo"],
  pomeriggio: ["Quali task mi restano oggi?", "Quanto mi resta da studiare?", "Quante calorie mi restano oggi?", "Cosa ho in agenda stasera?", "Segna 12 euro di caffè"],
  cena: ["Cosa mangio a cena?", "Quante calorie mi restano oggi?", "Cosa ho in agenda domani?", "Quali task mi restano oggi?", "Segna 12 euro di cena"],
  tardi: ["Cosa ho in agenda oggi?", "Quali task ho oggi?", "Quanto ho speso questo mese?", "Quando gioca la mia squadra?", "Segna 12 euro di caffè"],
  notte: ["Com'è andata la giornata?", "Cosa ho in agenda domani?", "Quante abitudini ho fatto oggi?", "Quanto ho speso oggi?", "Quando gioca la mia squadra?"],
};
export function suggerimentiPerOra(fase) {
  return PER_ORA[fase] ? [...PER_ORA[fase]] : [...GENERIC_SUGGESTIONS];
}
