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
  descrizione: "La tua agenda e i task: cosa hai oggi, domani, questa settimana, quando sei libero.",
  ruolo: "Rispondi su agenda, impegni e task. Per 'quando sono libero' o 'trovami un momento per…' usa SEMPRE lo strumento tempo_libero e proponi solo quei buchi: non calcolare gli orari a mano.",
  tools: ["task_aperti", "calendario", "tempo_libero", "task_completati", "missioni"],
  gratis: true,
  priorita: 0.5, // l'agenda cede il passo a ogni agente di dominio
  // Parole d'agenda vere...
  trigger: /(\btask\b|compit|da fare|agenda|calendario|appuntament|impegn|riunion|scadenz|\bscad\w*|prossimi giorni|pianific|\blibero\b|\blibera\b|\bmission\w*|a che punto (è|sono))/i,
  // ...e parole di tempo generiche ("oggi", "domani"): da sole portano qui, ma perdono contro ogni altro agente.
  triggerDebole: /(settiman|\bdomani\b|dopodomani|giornata|\boggi\b)/i,
};
