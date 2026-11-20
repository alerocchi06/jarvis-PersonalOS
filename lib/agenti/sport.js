// Calcio e Formula 1: dati pubblici, per questo può usare un'AI gratuita.
export default {
  id: "sport",
  icona: "⚽",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Quando gioca la mia squadra?",
    "Quando c'è la prossima gara di F1?",
    "Com'è la classifica di Serie A?",
  ],
  nome: "Sport",
  descrizione: "Calcio (la tua squadra) e Formula 1: prossime partite e gare, classifiche, risultati.",
  ruolo: "Rispondi su calcio (la squadra del cuore) e Formula 1: prossime partite e gare, classifiche, risultati.",
  tools: ["sport", "f1"],
  gratis: true,
  priorita: 2,
  trigger: /(\bpartit|\bgara\b|\bgare\b|formula|\bf1\b|classifica|serie a|\bcalcio\b|campionato|risultat|\bsquadra\b|gran premio|\bgp\b)/i,
};
