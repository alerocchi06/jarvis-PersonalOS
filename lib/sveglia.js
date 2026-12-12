// La parola di attivazione delle "mani libere": "Ehi Jarvis, compra il latte" → "compra il latte". Il nome è quello dell'app
// (Jarvis, Profilo2, Profilo3); si accettano le trascrizioni storpiate più comuni, perché non sono parole italiane. Pura.
const STORPIATURE = { jarvis: ["jarvis", "giarvis", "jarves"], profilo2: ["profilo2", "edit"], profilo3: ["profilo3"] };

// null = non ti ho chiamato; "" = solo il nome (aspetta il resto); altrimenti il comando.
export function comandoSveglia(trascritto, nome = "Jarvis") {
  const base = String(nome).toLowerCase();
  const nomi = (STORPIATURE[base] || [base]).join("|");
  const m = String(trascritto || "").match(new RegExp(`\\b(?:ehi|ei|eh|e|hey|ok|ciao),?\\s*(?:${nomi})\\b[,.]?\\s*(.*)$`, "i"));
  return m ? m[1].trim() : null;
}
