export default {
  id: "interessi",
  icona: "📚",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Che libro sto leggendo?",
    "Quali viaggi ho in programma?",
    "Quanti libri ho letto finora?",
  ],
  nome: "Letture e viaggi",
  descrizione: "Libri letti e da leggere, viaggi passati e in programma.",
  ruolo: "Rispondi su libri letti o da leggere e sui viaggi (passati e in programma).",
  tools: ["letture", "viaggi"],
  gratis: true,
  priorita: 1,
  trigger: /(\blibr[oi]\b|\bletture\b|leggendo|\bleggere\b|\bviagg|vacanza|\bvolo\b|\bhotel\b|\bfilm\b|serie tv|consigliat|da leggere|da vedere)/i,
};
