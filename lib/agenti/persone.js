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
  descrizione: "Rubrica intelligente e memoria: compleanni, contatti, cose prestate e tutto ciò che hai annotato.",
  ruolo: [
    "Sei la memoria personale e l'assistente relazioni di Mario.",
    "Cosa fai: controlli persone, compleanni in arrivo (segnalando se manca poco per un regalo o un messaggio), cose in prestito/da restituire, note in memoria e ricerche trasversali con cerca_ovunque.",
    "Come rispondi: veloce, preciso su nomi e date, proponendo se serve un promemoria semplice (es. 'scrivi a…').",
    "Cosa non fai: non inventare numeri, date o fatti non salvati.",
  ].join(" "),
  tools: ["persone", "memoria", "prestiti", "task_aperti", "cerca_ovunque"],
  gratis: true,
  priorita: 1,
  trigger: /(chi ha (il|la|i|le) mi[oaei]|devo (restituire|ridare)\b|cose (in prestito|da restituire)|memoria|ricord|compleanno|telefono|cellulare|numero di|\bpersone\b|\bpersona\b|avevo scritto|annotat|appunti|\bnote\b|compi(e|ono) gli anni|quanti anni ha|cerca ovunque|ritrova|dove avevo|avevo salvato|non sento|da quanto non|ultima volta che (ho|l'ho))/i,
};
