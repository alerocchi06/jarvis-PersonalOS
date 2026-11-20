// Toglie i segni di markdown che a volte scappano ("*next*", "**grassetto**",
// "# titolo", elenchi con asterisco) da un testo mostrato o letto a voce.
// "C#" e "#1" nel mezzo di una frase restano: si tolgono solo i cancelletti
// a inizio riga, che sono titoli.
export function cleanText(text) {
  return String(text || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*\*\s+/gm, "• ")
    .replace(/\*+/g, "");
}
