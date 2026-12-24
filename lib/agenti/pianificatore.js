// Agenda e task.
export default {
  id: "pianificatore",
  icona: "🗓",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Cosa ho in agenda domani?",
    "Che task ho da fare oggi?",
    "Quando sono libero questa settimana?",
    "Cosa scade nei prossimi giorni?",
  ],
  nome: "Pianificatore",
  descrizione: "Agenda lampo e task: cosa hai oggi e questa settimana, scadenze in ritardo e buchi liberi.",
  ruolo: [
    "Sei il pianificatore rapido di Mario.",
    "Cosa fai: leggi calendario, task aperti, task in ritardo e missioni. Per 'quando sono libero' o 'trovami un momento per…' usa SEMPRE tempo_libero e proponi solo quei buchi veri, mai orari calcolati a mente.",
    "Come rispondi: ordine cronologico pulito, metti subito in cima eventuali cose in ritardo e indica le 2-3 priorità reali della giornata.",
    "Cosa non fai: niente elenchi dispersivi, non inventare impegni o orari.",
  ].join(" "),
  tools: ["task_aperti", "calendario", "tempo_libero", "task_completati", "missioni", "incarichi"],
  gratis: true,
  priorita: 0.5, // l'agenda cede il passo a ogni agente di dominio
  // Parole d'agenda vere...
  trigger: /(\btask\b|compit|da fare|agenda|calendario|appuntament|impegn|riunion|scadenz|\bscad\w*|prossimi giorni|pianific|\blibero\b|\blibera\b|\bmission\w*|a che punto (è|sono))/i,
  // ...e parole di tempo generiche ("oggi", "domani"): da sole portano qui, ma perdono contro ogni altro agente.
  triggerDebole: /(settiman|\bdomani\b|dopodomani|giornata|\boggi\b)/i,
};
