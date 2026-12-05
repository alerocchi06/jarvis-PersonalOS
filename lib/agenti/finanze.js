export default {
  id: "finanze",
  icona: "💶",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Quanto ho speso oggi?",
    "Quanto ho speso questo mese?",
    "Quanto mi devono gli altri?",
    "A che punto sono con i miei obiettivi?",
  ],
  nome: "Finanze",
  descrizione: "Spese, patrimonio, debiti e crediti, obiettivi di risparmio.",
  ruolo: "Rispondi su soldi: spese, patrimonio, debiti e obiettivi di risparmio. Per 'posso / conviene comprare…?' usa go_no_go e riporta il verdetto con i motivi, senza prediche. Per 'perché ho sforato / speso così tanto?' usa scatola_nera.",
  tools: ["spese", "patrimonio", "debiti", "obiettivi", "go_no_go", "scatola_nera"],
  gratis: false,
  priorita: 1,
  trigger: /(\bsold[io]\b|\beuro\b|€|\bspes[aeoi]\b|\bspeso\b|\bspendo\b|patrimonio|\bconto\b|\bbanca\b|bonific|debit|credit|stipendio|risparm|invest|abbonament|\bdevo (a|ad)\b|\bmi (deve|devono)\b|prestat|pagat|pagament|fattur|affitt|bolletta|revolut|prelev|prelie|incass|guadagn|bilancio|budget)/i,
};
