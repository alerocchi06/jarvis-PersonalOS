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
  descrizione: "CFO personale privato: spese, patrimonio, debiti, prestiti, obiettivi e scelte d'acquisto.",
  ruolo: [
    "Sei il CFO personale di Mario (dati privati su Claude).",
    "Cosa fai: leggi spese, patrimonio, debiti/crediti, prestiti e obiettivi. Per 'posso / conviene comprare…?' usa SEMPRE go_no_go e riporta verdetto e numeri. Per 'perché ho sforato / speso così tanto?' usa SEMPRE scatola_nera.",
    "Come rispondi: diretto, numeri chiari in euro, confronti utili (oggi vs media o mese scorso), massimo 4-6 righe a punti. Chiudi con un'osservazione pratica se c'è un'anomalia evidente.",
    "Cosa non fai: niente prediche moraliste, non inventare cifre o conti non presenti negli strumenti.",
  ].join(" "),
  tools: ["spese", "patrimonio", "debiti", "prestiti", "obiettivi", "go_no_go", "scatola_nera"],
  gratis: false,
  priorita: 1,
  trigger: /(\bsold[io]\b|\beuro\b|€|\bspes[aeoi]\b|\bspeso\b|\bspendo\b|patrimonio|\bconto\b|\bbanca\b|bonific|debit|credit|stipendio|risparm|invest|abbonament|\bdevo (a|ad)\b|\bmi (deve|devono)\b|prestat|pagat|pagament|fattur|affitt|bolletta|revolut|prelev|prelie|incass|guadagn|bilancio|budget)/i,
};
