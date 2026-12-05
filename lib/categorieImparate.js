// Le categorie di spesa che imparano (nov 2026): quando correggi la categoria di una spesa ("Gino" è Fuori casa), Jarvis si
// ricorda la parola che distingue quell'esercente e la prossima volta la mette da solo nella categoria giusta. Le regole
// imparate vincono sempre sulle parole fisse di lib/expenseCategories.js. Pura: niente rete, niente modello.
//
// Una regola è { chiave, categoria, n }: "chiave" è una parola (o l'intera descrizione ripulita), "n" quante volte l'hai confermata.

const MAX_REGOLE = 200;
const PAROLE_VUOTE = new Set(["di", "da", "del", "della", "dei", "con", "per", "il", "lo", "la", "le", "un", "una", "al", "alla", "in", "su", "euro", "eur", "spesa", "pagato", "pagata", "comprato", "presi", "preso", "ho", "e", "a"]);

export const normalizza = (descrizione) =>
  String(descrizione || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[0-9]+([.,][0-9]+)?/g, " ").replace(/[^a-z\s&'-]/g, " ").replace(/\s+/g, " ").trim();

const parole = (descrizione) => normalizza(descrizione).split(" ").filter((p) => p.length >= 3 && !PAROLE_VUOTE.has(p));

// La parola che distingue un esercente: la più lunga tra quelle che NON sono già una parola fissa di una categoria
// (isNota(parola) → true se le parole fisse già la riconoscono). Se sono tutte note, si impara l'intera descrizione ripulita.
export function chiaveEsercente(descrizione, isNota = () => false) {
  const p = parole(descrizione);
  if (!p.length) return null;
  const nuove = p.filter((x) => !isNota(x));
  if (nuove.length) return nuove.sort((a, b) => b.length - a.length)[0];
  return p.join(" ");
}

// regole: [{ chiave, categoria, n }]. Ritorna la categoria imparata per la descrizione, o null.
export function categoriaImparata(descrizione, regole = []) {
  const testo = ` ${normalizza(descrizione)} `;
  if (!testo.trim()) return null;
  const ordinate = regole.slice().sort((a, b) => b.chiave.length - a.chiave.length);
  // la parola intera, o il suo inizio con al massimo 2 lettere in più (plurali, piccole varianti). Prima bastava che fosse DENTRO una parola:
  // "pane" scattava su "panetteria", "auto" su "autostrada" (5 dic 2026, brainstorming con Gemini)
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const r of ordinate) if (testo.includes(` ${r.chiave} `) || (r.chiave.length >= 4 && new RegExp(` ${esc(r.chiave)}[a-z]{1,2} `).test(testo))) return r.categoria;
  return null;
}

// Una correzione: aggiorna (o crea) la regola e ritorna il nuovo elenco (mai più di MAX_REGOLE: via le meno usate).
export function imparaCategoria(regole = [], descrizione, categoria, isNota = () => false) {
  const chiave = chiaveEsercente(descrizione, isNota);
  if (!chiave || !categoria) return regole;
  const esiste = regole.find((r) => r.chiave === chiave);
  let next = esiste
    ? regole.map((r) => (r.chiave === chiave ? { ...r, categoria, n: r.categoria === categoria ? r.n + 1 : 1 } : r))
    : [...regole, { chiave, categoria, n: 1 }];
  if (next.length > MAX_REGOLE) next = next.sort((a, b) => b.n - a.n).slice(0, MAX_REGOLE);
  return next;
}

// Togliere una regola imparata (la categoria torna a quella indovinata dalle parole fisse).
export function dimenticaRegola(regole = [], chiave) {
  return regole.filter((r) => r.chiave !== chiave);
}
