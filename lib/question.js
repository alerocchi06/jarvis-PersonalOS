// Non decidi in anticipo se quello che stai per dire è un'informazione o
// una domanda (Parte 6) — lo dici e basta, e si capisce da solo. Una sola
// regola per la barra di cattura (browser) e per il bot Telegram (server):
// prima il bot non la conosceva e "quanto ho speso questo mese?" finiva
// archiviato come una cattura invece di ricevere una risposta.
const INTERROGATIVES = ["chi", "cosa", "come", "quando", "dove", "perché", "perche", "quanto", "quanti", "quanta", "quante", "quale", "quali"];

export function isQuestion(text) {
  const trimmed = text.trim();
  if (trimmed.endsWith("?")) return true;
  const firstWord = trimmed.split(/\s+/)[0]?.toLowerCase().replace(/[^a-zàèéìòù]/g, "");
  return INTERROGATIVES.includes(firstWord);
}
