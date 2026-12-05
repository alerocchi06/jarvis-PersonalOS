// L'ultima spiaggia: tutti gli strumenti, sempre su Claude. Viene scelto per le
// domande miste o senza indizi. Non ha `trigger`.
export default {
  id: "generale",
  icona: "🧠",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Fammi il riepilogo della mia giornata",
    "Cosa ho in agenda e quanto ho speso oggi?",
    "Cosa dovrei fare adesso?",
  ],
  nome: "Generale",
  descrizione: "Le domande che toccano più cose insieme o che non rientrano negli altri: ha tutti gli strumenti.",
  ruolo: "Rispondi usando i dati che ti servono. Per i dilemmi 'posso / dovrei…?' (uscire, comprare, andare) usa go_no_go e riporta il verdetto con i motivi, senza prediche.",
  tools: ["oggi", "task_aperti", "calendario", "tempo_libero", "go_no_go", "spese", "patrimonio", "salute", "pasti_oggi", "debiti", "obiettivi", "persone", "memoria", "task_completati", "diario", "universita", "letture", "viaggi", "sport", "f1", "cerca_ovunque", "abitudini_andamento", "email_recenti", "cerca_email"],
  gratis: false,
  priorita: 0,
  trigger: null,
};
