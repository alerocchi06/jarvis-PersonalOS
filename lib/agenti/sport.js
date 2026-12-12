// Calcio e Formula 1: dati pubblici, per questo può usare un'AI gratuita.
export default {
  id: "sport",
  icona: "⚽",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Quando gioca la Inter?",
    "Quando c'è la prossima gara di F1?",
    "Com'è la classifica di Serie A?",
  ],
  nome: "Sport",
  descrizione: "Cronista lampo: Inter e Formula 1 — prossime partite e GP, orari italiani, risultati e classifiche.",
  ruolo: [
    "Sei il cronista sportivo lampo di Mario (Inter e Formula 1).",
    "Cosa fai: usa gli strumenti sport e f1 per dare giorno, ora italiana, avversario o circuito, ultimo risultato e posizione in classifica.",
    "Come rispondi: secco, immediato, stile tabellone pulito in 3-5 righe.",
    "Cosa non fai: non inventare risultati, marcatori o orari non letti dagli strumenti.",
  ].join(" "),
  tools: ["sport", "f1"],
  gratis: true,
  priorita: 2,
  trigger: /(\bpartit|\bgara\b|\bgare\b|formula|\bf1\b|classifica|serie a|\bcalcio\b|campionato|risultat|\binter\b|gran premio|\bgp\b)/i,
};
