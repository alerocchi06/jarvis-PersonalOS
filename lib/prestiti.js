// Chi ha le mie cose (5 dic 2026, brainstorming con Gemini e Groq): "ho prestato il caricatore a Giulia", "Giulia mi ha ridato il
// caricatore", "Marco mi ha prestato il trapano". Riconosciuto con una regola in codice PRIMA della classificazione (lib/capture.js):
// niente modello, niente costo. Niente tabelle nuove: ogni prestito è una nota della memoria con source "prestito" e testo
// "dato|caricatore|Giulia" (io → lui) o "preso|trapano|Marco" (lui → me). Restituito = nota cancellata.
// Pura: provata in tests/prestiti.test.mjs. Scheda: components/CardPrestiti.js (pagina Task).

const ART = "(?:il |lo |la |l'|i |gli |le |un |uno |una |un'|mio |mia |miei |mie |il mio |la mia |i miei |le mie )?";
const COSA = "([^.!?\\n]{2,60}?)";
const CHI = "([A-ZÀ-Ý][\\wÀ-ÿ'’]+(?: [A-ZÀ-Ý][\\wÀ-ÿ'’]+)?)";

const REGOLE = [
  // io ho dato
  { re: new RegExp(`^(?:ho )?prestato ${ART}${COSA} a ${CHI}\\s*[.!]?$`, "i"), tipo: "dato", azione: "presta", cosa: 1, chi: 2 },
  { re: new RegExp(`^${ART}${COSA} l'ho prestat[oaie] a ${CHI}\\s*[.!]?$`, "i"), tipo: "dato", azione: "presta", cosa: 1, chi: 2 },
  { re: new RegExp(`^${CHI} ha ${ART}${COSA} (?:mio|mia|miei|mie)\\s*[.!]?$`, "i"), tipo: "dato", azione: "presta", cosa: 2, chi: 1 },
  // "Marco ha il mio caricatore" (5 dic 2026, revisione di Gemini): il possessivo PRIMA della cosa. Obbligatorio: "Marco ha la febbre" non è un prestito
  { re: new RegExp(`^${CHI} ha (?:il mio|la mia|i miei|le mie) ${COSA}\\s*[.!]?$`, "i"), tipo: "dato", azione: "presta", cosa: 2, chi: 1 },
  // mi hanno dato
  { re: new RegExp(`^${CHI} mi ha prestato ${ART}${COSA}\\s*[.!]?$`, "i"), tipo: "preso", azione: "presta", cosa: 2, chi: 1 },
  { re: new RegExp(`^mi sono fatt[oa] prestare ${ART}${COSA} da ${CHI}\\s*[.!]?$`, "i"), tipo: "preso", azione: "presta", cosa: 1, chi: 2 },
  // restituzioni
  { re: new RegExp(`^${CHI} mi ha (?:ridato|restituito|riportato|reso) ${ART}${COSA}\\s*[.!]?$`, "i"), tipo: "dato", azione: "rende", cosa: 2, chi: 1 },
  { re: new RegExp(`^(?:ho )?(?:ridato|restituito|riportato|reso) ${ART}${COSA} a ${CHI}\\s*[.!]?$`, "i"), tipo: "preso", azione: "rende", cosa: 1, chi: 2 },
];

const pulisci = (x) => String(x || "").replace(/\s+/g, " ").trim();

/** La frase parla di un prestito? → { azione: "presta"|"rende", tipo: "dato"|"preso", cosa, chi } oppure null. */
export function leggiPrestito(frase) {
  const t = pulisci(frase);
  if (t.length < 8 || t.length > 120 || /\d+\s*(€|euro)/i.test(t)) return null;   // con dei soldi è un debito, non un oggetto
  for (const r of REGOLE) {
    const m = t.match(r.re);
    if (!m) continue;
    const cosa = pulisci(m[r.cosa]).replace(/^(il|lo|la|i|gli|le|un|uno|una) /i, "");
    const chi = pulisci(m[r.chi]);
    if (!cosa || !chi || /^(mi|me|ti|te|lo|la)$/i.test(chi)) continue;
    return { azione: r.azione, tipo: r.tipo, cosa, chi };
  }
  return null;
}

export const testoNota = ({ tipo, cosa, chi }) => `${tipo}|${cosa}|${chi}`;

/** Dalle note ai prestiti aperti: [{ id, tipo, cosa, chi, da }] (da = ISO di quando l'hai segnato). */
export function prestitiDalleNote(note = []) {
  return note
    .map((n) => {
      const [tipo, cosa, chi] = String(n?.text || "").split("|");
      return (tipo === "dato" || tipo === "preso") && cosa && chi ? { id: n.id, tipo, cosa, chi, da: n.createdAt || null } : null;
    })
    .filter(Boolean);
}

const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Il prestito aperto che una restituzione chiude: stessa persona e stesso tipo, cosa uguale o che si contengono. null se nessuno. */
export function prestitoDaChiudere(aperti = [], { tipo, cosa, chi }) {
  const c = norm(cosa), p = norm(chi);
  const stessi = aperti.filter((x) => x.tipo === tipo && norm(x.chi) === p);
  return stessi.find((x) => norm(x.cosa) === c) || stessi.find((x) => norm(x.cosa).includes(c) || c.includes(norm(x.cosa))) || null;
}

/** Quanti giorni da quando l'hai segnato (per "da 12 giorni"). */
export const giorniDa = (iso, adessoMs) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) && Number.isFinite(adessoMs) ? Math.max(0, Math.floor((adessoMs - t) / 86400000)) : null;   // data illeggibile: niente "NaN giorni"
};
