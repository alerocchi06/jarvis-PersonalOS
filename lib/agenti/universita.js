export default {
  id: "universita",
  icona: "🎓",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Che lezioni ho domani?",
    "Quando è il prossimo esame?",
    "Che materie ho questa settimana?",
    "Cosa devo studiare oggi?",
  ],
  nome: "Università",
  descrizione: "Orario delle lezioni, esami, materie e il piano di studio giorno per giorno.",
  ruolo: "Rispondi sull'università: orario delle lezioni, esami e materie. Per 'quando ho tempo per studiare' usa SEMPRE lo strumento tempo_libero e proponi solo quei buchi.",
  tools: ["universita", "calendario", "tempo_libero", "piano_studio"],
  gratis: true,
  priorita: 1,
  trigger: /(universit|\blezion|\besam[ei]\b|\bcors[oi]\b|analisi|chimica|\bprof\b|\baula\b|\btest\b|\bcfu\b|crediti|\bvoti?\b|libretto|sessione|\blaurea|\btesi\b|\bstudi\w*|piano di studio)/i,
};
