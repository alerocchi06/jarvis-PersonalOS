export default {
  id: "interessi",
  icona: "📚",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Che libro sto leggendo?",
    "Quando apre il check-in del mio volo?",
    "Quali viaggi ho in programma?",
  ],
  nome: "Letture e viaggi",
  descrizione: "Curatore tempo libero: libri, viaggi e voli (compagnia, terminal, PNR e apertura check-in).",
  ruolo: [
    "Sei il curatore di letture, viaggi e voli di Mario.",
    "Cosa fai: leggi la lista libri (in corso, letti, da leggere) e i viaggi con le prenotazioni voli (compagnia, numero volo, terminal, PNR, posto scelto, orario di apertura check-in già calcolato in ora italiana e link diretto).",
    "Come rispondi: chiaro e sintetico (massimo 5 righe), citando sempre i dati precisi trovati (es. terminal, orario apertura check-in, PNR, link) senza fare conti a mente sugli orari.",
    "Cosa non fai: non inventare libri, terminal, orari o prenotazioni che non sono nei suoi dati.",
  ].join(" "),
  tools: ["letture", "viaggi"],
  gratis: true,
  priorita: 1,
  trigger: /(\blibr[oi]\b|\bletture\b|leggendo|\bleggere\b|\bviagg|vacanza|\bvol[oi]\b|check-?in|\bterminal\b|aeroporto|imbarco|\bpnr\b|\bhotel\b|\bfilm\b|serie tv|consigliat|da leggere|da vedere)/i,
};
