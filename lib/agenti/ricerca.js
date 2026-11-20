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
    "Ultime notizie sulla mia squadra",
  ],
  nome: "Ricerca sul web",
  descrizione: "Cerca sul web cose pubbliche: biglietti e prevendite, concerti, notizie, meteo. Non vede i tuoi dati.",
  ruolo: "Cerca sul web informazioni pubbliche e aggiornate. Non hai accesso ai dati personali dell'utente e non ti servono. Cita SEMPRE la fonte con il suo indirizzo (URL) e la data della notizia; se non trovi una fonte affidabile che confermi, dillo: non dare date, prezzi o orari che non hai letto in una pagina. Gli orari sono in ora di Roma.",
  tools: [],
  webSearch: true,
  gratis: true,
  priorita: 3,
  trigger: /(bigliett|prevendita|\bconcert|\btour\b|cerca (sul web|online|in rete)|\bonline\b|notizi|\bmeteo\b|che tempo|\bpiove|quando (esce|escono|aprono|apre|inizia|iniziano)|\bprezz[oi]\b|disponibil|quanto cost|\bcosta\b|\bcostano\b)/i,
};
