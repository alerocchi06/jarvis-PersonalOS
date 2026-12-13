// I modelli Claude di Jarvis, in un posto solo (5 dic 2026: passaggio a Sonnet 5.5 e Haiku 5.5, deciso con l'utente). Prima ogni file
// aveva il suo nome scritto a mano ("claude-sonnet-5", "claude-haiku-4-5-20251001"): cambiare modello voleva dire toccarne 23.
//   Sonnet 5.5: stesso prezzo di Sonnet 5 ($2 / $10 per milione di token), più capace.
//   Haiku 5.5: $0,10 / $0,50 (dieci volte meno di Haiku 4.5) per classificare, dividere, tradurre, telefonare.
// ANTHROPIC_MODEL (e PHONE_CALL_MODEL per la telefonata) restano per forzare un modello da Vercel senza toccare il codice.
export const MODELLO_SONNET = "claude-sonnet-5-5";
export const MODELLO_HAIKU = "claude-haiku-5-5";

/**
 * Come chiedere "rispondi senza ragionare prima" a QUESTO modello (da spargere nella richiesta: `...senzaPensiero(model)`).
 * I modelli nuovi lo vogliono in modi diversi, e il modo sbagliato è un errore 400:
 *   - Sonnet 5.5: `{ type: "disabled" }` è rifiutato; si spegne con `{ type: "between_tools" }`;
 *   - Opus 5.5, Fable, Mythos: non si spegne affatto: niente campo (si regola con lo sforzo);
 *   - gli altri (Haiku 5.5 allo sforzo di serie, Sonnet 5, Haiku 4.5): `{ type: "disabled" }`.
 * Haiku 5.5, se non gli si dice niente, ragiona: per questo anche le chiamate rapide (telefonata, traduzione) passano di qui.
 */
export function senzaPensiero(modello) {
  const m = String(modello || "");
  if (/sonnet-5-5/.test(m)) return { thinking: { type: "between_tools" } };
  if (/opus-5-5|fable|mythos/.test(m)) return {};
  return { thinking: { type: "disabled" } };
}

// Scelta intelligente del modello Claude quando una domanda resta su Anthropic (privacy o complessità):
//  • salute e posta: letture/riepiloghi privati rapidi → Haiku 5.5 (20× più economico, resta 100% privato su Claude).
//  • finanze, operativo, generale (e tutto il resto): calcoli critici, azioni reali o ragionamento incrociato → Sonnet 5.5.
const AGENTI_CLAUDE_LEGGERI = new Set(["salute", "posta"]);

export function modelloClaudePerAgente(agentId) {
  return AGENTI_CLAUDE_LEGGERI.has(agentId) ? MODELLO_HAIKU : MODELLO_SONNET;
}
