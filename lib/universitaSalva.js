// Come si salva l'Università senza cancellare il lavoro fatto altrove. Funzioni pure, provate in tests/universitaSalva.test.mjs.
//
// La schermata tiene una copia dell'Università letta quando la apri. Prima, salvare un esame o una lezione riscriveva TUTTA quella
// copia: se intanto avevi spuntato voci del piano dal telefono, le spunte sparivano. Ora si scrivono solo le parti cambiate davvero
// (esami, orario, piano, ...) sopra la copia appena riletta dal server; tutto il resto resta com'è sul server.

// Le parti (chiavi di primo livello) cambiate fra `prima` e `dopo`: ogni modifica crea un oggetto nuovo solo per la parte che tocca
// ({ ...university, exams }), quindi basta il confronto per riferimento.
export function partiCambiate(prima, dopo) {
  const chiavi = new Set([...Object.keys(prima || {}), ...Object.keys(dopo || {})]);
  return [...chiavi].filter((k) => (prima || {})[k] !== (dopo || {})[k]);
}

// Quello da scrivere: la copia fresca del server con sopra SOLO le parti cambiate. Senza copia fresca (non si è riusciti a
// rileggerla) si scrive `dopo` come prima.
export function suCopiaFresca(prima, dopo, fresca) {
  if (!fresca) return dopo;
  const out = { ...fresca };
  for (const k of partiCambiate(prima, dopo)) {
    if (dopo && k in dopo) out[k] = dopo[k];
    else delete out[k];
  }
  return out;
}
