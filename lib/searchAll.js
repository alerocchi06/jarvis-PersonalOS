// "Dove avevo scritto di…?": cerca una parola o una frase in tutto quello che
// Jarvis sa — memoria, task, catture, persone, spese, appuntamenti, debiti —
// e restituisce i risultati migliori con da dove vengono. Pura, senza rete:
// riceve lo stato già letto. Niente "intelligenza": confronto di parole senza
// accenti né maiuscole, con un po' di tolleranza per i plurali.
const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const STOP = new Set(["il", "lo", "la", "le", "gli", "un", "una", "di", "del", "della", "dei", "delle", "da", "in", "su", "per", "con", "che", "e", "a", "al", "ho", "mi", "ti", "si"]);

export function tokens(query) {
  return [...new Set(fold(query).split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !STOP.has(t)))];
}

// Un termine corrisponde se è una parola intera o l'INIZIO di una parola (bolletta ~
// bollette: per i termini lunghi basta l'inizio). Mai nel mezzo di una parola:
// "inter" non deve trovare "colazione" né "cancellazione".
function matches(words, term) {
  const stem = term.length >= 5 ? term.slice(0, term.length - 1) : term;
  return words.some((w) => w === term || w.startsWith(stem));
}

function itemsOf(state) {
  const out = [];
  for (const m of state.memory || []) out.push({ tipo: "memoria", testo: m.text, data: m.createdAt });
  for (const t of state.tasks || []) out.push({ tipo: t.completedAt ? "task completato" : "task", testo: [t.title, t.note].filter(Boolean).join(" — "), data: t.completedAt || t.createdAt });
  for (const c of state.captures || []) out.push({ tipo: "cattura", testo: c.testo, data: c.createdAt });
  for (const p of state.people || []) out.push({ tipo: "persona", testo: p.name, data: null });
  for (const e of state.expenses || []) out.push({ tipo: "spesa", testo: `${e.description || ""}${e.amount != null ? ` (${e.amount} €)` : ""}`, data: e.createdAt });
  for (const a of state.appointments || []) out.push({ tipo: "appuntamento", testo: a.title, data: a.start });
  return out.filter((i) => i.testo);
}

// Ordine: prima chi contiene più termini della ricerca, poi il più recente.
export function searchEverywhere(state, query, { limit = 12 } = {}) {
  const terms = tokens(query);
  if (!terms.length) return [];
  const scored = [];
  for (const item of itemsOf(state)) {
    const words = fold(item.testo).split(/[^a-z0-9]+/).filter(Boolean);
    const hit = terms.filter((t) => matches(words, t)).length;
    if (hit === 0) continue;
    scored.push({ ...item, score: hit / terms.length, completo: hit === terms.length });
  }
  scored.sort((a, b) => b.score - a.score || String(b.data || "").localeCompare(String(a.data || "")));
  return scored.slice(0, limit).map(({ tipo, testo, data, completo }) => ({ tipo, testo: testo.length > 220 ? `${testo.slice(0, 217)}…` : testo, data: data || null, tutte_le_parole: completo }));
}
