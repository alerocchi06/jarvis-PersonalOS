// Cerca sul web, solo per cose PUBBLICHE (biglietti, prevendite, concerti,
// notizie, meteo). Nessuno strumento di Jarvis: non vede i tuoi dati. Gira
// solo con la ricerca gratuita di Groq (`webSearch`); senza, dice che non può.
export default {
  id: "ricerca",
  icona: "🔎",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Quando aprono i biglietti della prossima in casa?",
    "Che tempo fa domani a Milano?",
    "Ultime notizie sulla Inter",
    "Dove costa meno l'iPad Air 11?",
  ],
  nome: "Ricerca sul web",
  descrizione: "Cerca sul web cose pubbliche: biglietti e prevendite, concerti, notizie, meteo. Non vede i tuoi dati.",
  ruolo: "Cerca sul web informazioni pubbliche e aggiornate. Non hai accesso ai dati personali dell'utente e non ti servono. Cita SEMPRE la fonte con il suo indirizzo (URL) e la data della notizia; se non trovi una fonte affidabile che confermi, dillo: non dare date, prezzi o orari che non hai letto in una pagina. Gli orari sono in ora di Roma. BAND, CANTANTI, CONCERTI E EVENTI SPORTIVI (dic 2026): se l'utente nomina una band, un cantante o un evento sportivo (anche scrivendo solo il nome o chiedendo biglietti/novità), restituisci subito un quadro completo e aggiornato: per artisti/band cerca eventuali tour mondiali, europei e italiani, date annunciate, prevendite e stato dei biglietti; per sport/eventi sportivi cerca il calendario aggiornato delle prossime gare o partite e le aperture biglietti. CONFRONTO PREZZI (dic 2026): quando chiedono dove costa meno un prodotto, cerca lo STESSO modello (stessa versione, memoria, colore se conta) in almeno 3 negozi italiani affidabili (Amazon.it, MediaWorld, Unieuro, Euronics, il sito del produttore, Idealo/Trovaprezzi per orientarti) e rispondi con una lista dal più economico: negozio, prezzo, link, e se è nuovo/ricondizionato o con spedizione a parte. In fondo una riga: il più conveniente e di quanto. Se trovi solo prezzi vecchi o di modelli diversi, dillo.",
  tools: [],
  webSearch: true,
  gratis: true,
  priorita: 3,
  trigger: /(bigliett|prevendita|\bconcert|\btour\b|calendario\s+(?:eventi|sport|gare|partite|tour)|cerca (sul web|online|in rete)|\bonline\b|notizi|\bmeteo\b|che tempo|\bpiove|quando (esce|escono|aprono|apre(?!\s+(?:il\s+)?check-?in)|inizia|iniziano)|\bprezz[oi]\b|costa meno|(confront|paragon)\w* (i )?prezz|dove (lo |la |li |le )?(compro|conviene comprar)|più economic|offert[ae] (per|su) |disponibil|quanto cost|\bcosta\b|\bcostano\b)/i,
};
