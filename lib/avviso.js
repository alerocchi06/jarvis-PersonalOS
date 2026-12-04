"use client";

// Un salvataggio non riuscito si dice, non si nasconde: prima nella Home la modifica tornava indietro in silenzio (la spunta, il
// bicchiere d'acqua, il pasto...). Chi scrive chiama avvisaNonSalvato("la spunta"); components/AvvisoNonSalvato.js mostra
// "Non salvato: la spunta. Controlla la connessione e riprova." in basso per qualche secondo. Stessa idea dell'avviso di Università.
export const EVENTO_NON_SALVATO = "jarvis:non-salvato";

export function avvisaNonSalvato(cosa = "") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENTO_NON_SALVATO, { detail: { cosa } }));
}
