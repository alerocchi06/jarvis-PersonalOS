// Due aiuti per scripts/brainstorm.mjs (7 dic 2026: Groq non riceveva nessun file, perché ognuno da solo superava lo spazio, e
// inventava percorsi). Provati in tests/brainstormAiuti.test.mjs.

/** Il codice allegato dentro "max" caratteri: i file piccoli interi, ai grandi una parte uguale di quello che resta. */
export function dividiSpazio(allegati, max) {
  const quota = new Map();
  let resto = max;
  [...allegati].sort((a, b) => a.testo.length - b.testo.length).forEach((f, i, tutti) => {
    const q = Math.min(f.testo.length, Math.floor(resto / (tutti.length - i)));
    quota.set(f, q);
    resto -= q;
  });
  return allegati.map((f) => `--- ${f.nome} ---\n${f.testo.slice(0, quota.get(f))}${quota.get(f) < f.testo.length ? "\n(… tagliato qui per spazio: NON è un errore del codice)" : ""}\n`).join("");
}

const NON_FILE = new Set(["next.js", "node.js", "react.js", "vue.js"]);

/** I percorsi citati in una risposta che nel progetto non esistono. */
export function fileInventati(risposta, veri) {
  const citati = String(risposta).match(/[A-Za-z0-9_\-./[\]]*[A-Za-z0-9_\]]\.(?:mjs|jsx|tsx|css|sql|js|ts)\b/g) || [];
  const esiste = (c) => veri.some((v) => v === c || v.endsWith(`/${c}`));
  return [...new Set(citati)].filter((c) => !NON_FILE.has(c.toLowerCase()) && !esiste(c));
}
