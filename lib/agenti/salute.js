export default {
  id: "salute",
  icona: "❤️",
  // Domande di esempio mostrate quando tocchi la stanza (più quelle che hai già fatto).
  suggerimenti: [
    "Quante calorie ho mangiato oggi?",
    "Come ho dormito questa settimana?",
    "Com'è andato il mio peso?",
    "In che giorni salto le abitudini?",
  ],
  nome: "Salute",
  descrizione: "Peso, sonno, passi, pasti e calorie.",
  ruolo: "Rispondi su salute: peso, sonno, passi, pasti e calorie.",
  tools: ["salute", "pasti_oggi", "abitudini_andamento"],
  gratis: true,
  priorita: 1,
  trigger: /(salute|\bpeso\b|\bkg\b|calorie|\bkcal\b|\bdieta\b|\bpast[oi]\b|mangiat|dormit|\bsonno\b|\bpassi\b|glicemia|farmac|medic|allenam|allenar|palestra|\bmangi\w*|colazione|pranzo|\bcena\b|\bdorm\w*|pesat|pesarmi|pression|abitudin)/i,
};
