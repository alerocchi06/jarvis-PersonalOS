// Stima del costo di una chiamata a Claude Sonnet con ricerca web — non
// un conto esatto (il conto vero è nella Console Anthropic), solo
// abbastanza preciso da capire "cosa consuma di più" senza aprire la
// dashboard ogni volta. Tariffe di listino Sonnet 5.5 (dic 2026, lib/modelliClaude.js): $2/milione di token in
// ingresso, $10/milione in uscita, lettura dalla cache $0,10/milione; ricerca web $10 ogni 1000 ricerche
// (fisso, indipendente dal risultato). Aggiornare qui se cambiano.
// Tariffe di listino (dic 2026, lib/modelliClaude.js):
//  • Sonnet 5.5: $2 / $10 per milione di token (lettura cache $0,10/M)
//  • Haiku 5.5:  $0,10 / $0,50 per milione di token (lettura cache $0,01/M)
//  • Ricerca web: $10 ogni 1000 ricerche
const COST_PER_WEB_SEARCH = 10 / 1000;

export function estimateCost({ inputTokens = 0, outputTokens = 0, webSearches = 0, cacheReadTokens = 0, cacheWriteTokens = 0, model = "" }) {
  const isHaiku = /haiku-5-5/i.test(String(model || ""));
  const inputRate = (isHaiku ? 0.1 : 2) / 1_000_000;
  const outputRate = (isHaiku ? 0.5 : 10) / 1_000_000;
  const cacheReadRate = (isHaiku ? 0.01 : 0.1) / 1_000_000;
  const cacheWriteRate = inputRate * 1.25;
  const cost =
    inputTokens * inputRate +
    outputTokens * outputRate +
    cacheReadTokens * cacheReadRate +
    cacheWriteTokens * cacheWriteRate +
    webSearches * COST_PER_WEB_SEARCH;
  return Math.round(cost * 100000) / 100000;
}
