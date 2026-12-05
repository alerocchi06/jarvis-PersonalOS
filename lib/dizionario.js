// Il dizionario personale (5 dic 2026, brainstorming con Gemini e Groq): le TUE parole — "Gino = la pizzeria sotto casa", "Ateneo =
// università", "la verde = linea 4 del tram" — che Jarvis usa per capire meglio le catture. Visibile e modificabile (Impostazioni →
// Profilo e aspetto, components/CardDizionario.js), a differenza delle correzioni che impara da solo.
// Niente tabelle nuove: ogni voce è una nota della memoria con source "dizionario" e testo "parola = significato".
// Pura: provata in tests/dizionario.test.mjs. La usano lib/classify.js (istruzioni) e app/api/dizionario.

export const MAX_VOCI = 40;          // nelle istruzioni della classificazione: oltre, diventano lente e costose
export const SOURCE = "dizionario";

// Parole che NON possono essere una voce (caso limite trovato da Gemini): un "Domani" o un "Pranzo" nel dizionario confonderebbe le
// date e i pasti di tutte le catture.
const PAROLE_RISERVATE = new Set([
  "oggi", "domani", "dopodomani", "ieri", "stasera", "stamattina", "stanotte", "adesso", "ora", "mattina", "pomeriggio", "sera", "notte",
  "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato", "domenica", "settimana", "mese", "anno",
  "colazione", "pranzo", "cena", "merenda", "spuntino", "euro", "eur", "task", "spesa", "debito", "credito",
]);
const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Valida una voce. → { parola, significato } pulite, oppure { errore } con il motivo da mostrare. */
export function nuovaVoce(parola, significato) {
  const p = String(parola || "").replace(/\s+/g, " ").trim().replace(/[=\n]/g, "");
  const s = String(significato || "").replace(/\s+/g, " ").trim().replace(/\n/g, " ");
  if (p.length < 2 || p.length > 40) return { errore: "La parola va da 2 a 40 caratteri." };
  if (s.length < 2 || s.length > 120) return { errore: "Il significato va da 2 a 120 caratteri." };
  if (PAROLE_RISERVATE.has(norm(p))) return { errore: `"${p}" è una parola di tempo o di Jarvis: confonderebbe date e destinazioni.` };
  return { parola: p, significato: s };
}

/** Il testo della nota: "parola = significato". */
export const testoVoce = ({ parola, significato }) => `${parola} = ${significato}`;

/** Dalle note della memoria alle voci: [{ id, parola, significato }]; le note senza "=" si ignorano. Le più recenti vincono sui doppioni. */
export function vociDalleNote(note = []) {
  const viste = new Set();
  const out = [];
  for (const n of note) {
    const i = String(n?.text || "").indexOf("=");
    if (i < 1) continue;
    const parola = n.text.slice(0, i).trim();
    const significato = n.text.slice(i + 1).trim();
    if (!parola || !significato || viste.has(norm(parola))) continue;
    viste.add(norm(parola));
    out.push({ id: n.id, parola, significato });
  }
  return out;
}

/**
 * Solo le voci che compaiono nella frase (parola intera, senza badare a maiuscole e accenti). Il blocco intero nelle istruzioni, anche
 * con parole che non c'entrano, spostava altre frasi: "ricordati che Marco è allergico" passava da Memoria a Persone (provato, 5 dic
 * 2026). Così una frase senza parole del dizionario si classifica esattamente come prima, e le istruzioni restano corte.
 */
export function vociNellaFrase(voci = [], frase = "") {
  const f = ` ${norm(frase).replace(/[^a-z0-9]+/g, " ")} `;
  return voci.filter((v) => {
    const p = norm(v.parola).replace(/[^a-z0-9]+/g, " ").trim();
    return p && f.includes(` ${p} `);
  });
}

/** Il blocco per le istruzioni della classificazione ("" se il dizionario è vuoto). */
export function bloccoDizionario(voci = []) {
  const v = voci.slice(0, MAX_VOCI);
  if (!v.length) return "";
  return `\n\nIl dizionario personale dell'utente — parole sue, con il significato che hanno PER LUI (sono nomi propri di qualcuno, di un posto o di una cosa: non sono mai date, orari o destinazioni):\n${v.map((x) => `- "${x.parola}" = ${x.significato}`).join("\n")}\nUsale per capire la frase (es. dove avviene, di cosa parla), senza riscriverle nel titolo. Vale più delle regole generali sopra: una parola del dizionario che indica un posto, un negozio o una cosa non è qualcuno a cui si devono soldi, quindi con una cifra è una spesa ("finanze"), non un debito. Le frasi che non contengono parole del dizionario si classificano come sempre.`;
}
