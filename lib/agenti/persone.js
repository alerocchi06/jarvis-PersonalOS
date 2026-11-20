export default {
  id: "persone",
  icona: "👥",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Chi compie gli anni a breve?",
    "Cosa ho salvato in memoria di recente?",
    "Cerca ovunque: dentista",
    "Con chi non parlo da più tempo?",
  ],
  nome: "Persone e memoria",
  descrizione: "Le persone che conosci (compleanni, telefoni) e le note che hai salvato in memoria.",
  ruolo: "Rispondi sulle persone conosciute e su ciò che l'utente ha salvato in memoria.",
  tools: ["persone", "memoria", "task_aperti", "cerca_ovunque"],
  gratis: true,
  priorita: 1,
  trigger: /(memoria|ricord|compleanno|telefono|cellulare|numero di|\bpersone\b|\bpersona\b|avevo scritto|annotat|appunti|\bnote\b|compi(e|ono) gli anni|quanti anni ha|cerca ovunque|ritrova|dove avevo|avevo salvato|non sento|da quanto non|ultima volta che (ho|l'ho))/i,
};
