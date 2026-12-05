// Stima del costo di una chiamata a Claude Sonnet con ricerca web — non
// un conto esatto (il conto vero è nella Console Anthropic), solo
// abbastanza preciso da capire "cosa consuma di più" senza aprire la
// dashboard ogni volta. Tariffe di listino Sonnet 5.5 (dic 2026, lib/modelliClaude.js): $2/milione di token in
// ingresso, $10/milione in uscita, lettura dalla cache $0,10/milione; ricerca web $10 ogni 1000 ricerche
// (fisso, indipendente dal risultato). Aggiornare qui se cambiano.
const INPUT_PER_TOKEN = 2 / 1_000_000;
const OUTPUT_PER_TOKEN = 10 / 1_000_000;
const COST_PER_WEB_SEARCH = 10 / 1000;

// Il contesto marcato per la cache costa di più la prima volta (scrittura,
// 1,25× l'ingresso) e molto meno le volte dopo (lettura, 0,1×).
const CACHE_WRITE_PER_TOKEN = INPUT_PER_TOKEN * 1.25;
const CACHE_READ_PER_TOKEN = 0.1 / 1_000_000;   // Sonnet 5.5: $0,10 (non più un decimo dell'ingresso)

export function estimateCost({ inputTokens = 0, outputTokens = 0, webSearches = 0, cacheReadTokens = 0, cacheWriteTokens = 0 }) {
  const cost =
    inputTokens * INPUT_PER_TOKEN +
    outputTokens * OUTPUT_PER_TOKEN +
    cacheReadTokens * CACHE_READ_PER_TOKEN +
    cacheWriteTokens * CACHE_WRITE_PER_TOKEN +
    webSearches * COST_PER_WEB_SEARCH;
  return Math.round(cost * 100000) / 100000;
}
