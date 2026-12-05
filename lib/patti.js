// Patti con te stesso (5 dic 2026, brainstorming: idea scelta da Gemini). "Se entro venerdì non finisco la relazione, offro 15 € di
// pizza a Marco." Il patto è un'etichetta nascosta del task, come il giorno di Rimanda: "patto:15:Marco". Vale solo se il task ha un
// giorno (giorno:AAAA-MM-GG, lib/rimanda.js). Perso = non fatto entro la fine del giorno + 12 ore di grazia (idea di Gemini: chi lo finisce
// alle 23:30 e lo spunta la mattina dopo non deve pagare). Jarvis NON crea il debito da solo (finirebbe anche nell'app dell'amico
// collegato): lo propone, e decidi tu (components/CardPattiPersi.js). Pura: provata in tests/patti.test.mjs.
import { giornoDi } from "./rimanda.js";
import { isoDaRoma } from "./importaPiano.js";

export const PREFISSO = "patto:";
const piuGiorni = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Il patto di un task: { importo, persona } oppure null. */
export function pattoDi(task) {
  const tag = (task?.tags || []).find((t) => typeof t === "string" && t.startsWith(PREFISSO));
  if (!tag) return null;
  const [, importo, ...resto] = tag.split(":");
  const n = Number(String(importo).replace(",", "."));
  const persona = resto.join(":").trim();
  return Number.isFinite(n) && n > 0 && persona ? { importo: Math.round(n * 100) / 100, persona } : null;
}

/** Le etichette con il patto nuovo (o senza, se patto è null): l'eventuale patto vecchio si toglie. */
export function conPatto(tags, patto) {
  const resto = (tags || []).filter((t) => !(typeof t === "string" && t.startsWith(PREFISSO)));
  if (!patto) return resto;
  const persona = String(patto.persona || "").replace(/[:,]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  const importo = Math.round(Number(String(patto.importo).replace(",", ".")) * 100) / 100;
  if (!persona || !Number.isFinite(importo) || importo <= 0 || importo > 1000) return resto;
  return [...resto, `${PREFISSO}${importo}:${persona}`];
}

/** Quando scade un patto (ISO): mezzogiorno del giorno dopo la scadenza, ora di Roma. null senza giorno. */
export function scadenzaPatto(task) {
  const g = giornoDi(task);
  return g ? isoDaRoma(piuGiorni(g, 1), "12:00") : null;
}

/** I patti persi: task non fatti, con patto e giorno, oltre la scadenza con la grazia. → [{ task, patto }]. */
export function pattiPersi(tasks = [], adessoMs) {
  return tasks
    .map((t) => ({ task: t, patto: pattoDi(t), scade: scadenzaPatto(t) }))
    .filter((x) => x.patto && x.scade && adessoMs >= Date.parse(x.scade))
    // non fatto, oppure fatto DOPO la scadenza con la grazia (5 dic 2026, revisione di Gemini: prima un task finito in ritardo
    // faceva sparire il patto invece di farlo risultare perso)
    .filter((x) => !x.task.completedAt || Date.parse(x.task.completedAt) > Date.parse(x.scade))
    .map(({ task, patto }) => ({ task, patto }));
}
