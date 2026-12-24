// Mark XII · Dialogo continuo su richieste multiple con selezioni e modifiche parziali.
// Esempio: "Sposta Fisica a domani e ricordami di stampare gli appunti"
//       -> "Solo la seconda alle nove" -> esegue SOLO la seconda con "alle nove".
// Logica pura: zero rete, zero AI.

import { classificaConfermaVocale, normalizzaRispostaVocale } from "./voceConferma.js";

const ORDINALI = [
  { re: /\b(?:la\s+|il\s+)?(?:prima|primo|1[a°ª]?)\b/i, idx: 0 },
  { re: /\b(?:la\s+|il\s+)?(?:seconda|secondo|2[a°ª]?)\b/i, idx: 1 },
  { re: /\b(?:la\s+|il\s+)?(?:terza|terzo|3[a°ª]?)\b/i, idx: 2 },
  { re: /\b(?:la\s+|il\s+)?(?:quarta|quarto|4[a°ª]?)\b/i, idx: 3 },
  { re: /\b(?:la\s+|il\s+)?(?:quinta|quinto|5[a°ª]?)\b/i, idx: 4 },
];

const RE_ULTIMA = /\b(?:l['’]\s*)?(?:ultima|ultimo)\b/i;
const RE_ESCLUDI = /\b(?:togli|salta|tranne|escludi|senza|non(?:\s+fare|\s+salvare)?)\b/i;
const RE_SELEZIONA = /\b(?:solo|soltanto|unicamente|fai\s+solo|salva\s+solo|tieni\s+solo|la\s+prima|il\s+primo|la\s+seconda|il\s+secondo|la\s+terza|il\s+terzo|la\s+quarta|il\s+quarto|l['’]?\s*ultima|l['’]?\s*ultimo)\b/i;
const RE_TUTTE = /^(?:(?:s[iì]|ok(?:ay)?|va bene)[,\s]+)?(?:tutte|tutti|entrambe|entrambi|salvale\s+tutte|falle\s+tutte)(?:[\s,]+(?:grazie|pure|per favore))?$/i;
const RE_NESSUNA = /^(?:(?:no)[,\s]+)?(?:nessuna|nessuno|lascia\s+stare\s+tutto|annulla\s+tutto|non\s+salvare\s+niente)(?:[\s,]+(?:grazie|per favore))?$/i;

function estraiIndici(frase, lunghezza) {
  const trovati = new Set();
  for (const o of ORDINALI) {
    if (o.re.test(frase) && o.idx < lunghezza) trovati.add(o.idx);
  }
  if (RE_ULTIMA.test(frase) && lunghezza > 0) trovati.add(lunghezza - 1);
  return [...trovati].sort((a, b) => a - b);
}

// Estrae l'eventuale dettaglio aggiuntivo dopo la selezione ordinale (es. "alle nove", "domani alle 15").
function estraiModifica(frase) {
  let resto = String(frase || "").trim();
  // Rimuove prefissi di comando ("solo", "fai solo", "salva solo", "togli", "senza", ecc.)
  resto = resto.replace(/^(?:(?:ok(?:ay)?|va bene|allora|no|s[iì]|jarvis|ehi jarvis)[,\s]+)*/i, "");
  resto = resto.replace(/^(?:(?:fai|salva|tieni|registra|esegui|metti|togli|salta|escludi|senza|tranne|non\s+fare|non\s+salvare)\s+)*/i, "");
  resto = resto.replace(/^(?:solo|soltanto|unicamente)\s+/i, "");
  // Rimuove i riferimenti ordinali e le congiunzioni tra di essi ("la prima e la seconda")
  for (const o of ORDINALI) {
    resto = resto.replace(new RegExp(`(?:\\be\\s+)?${o.re.source}`, "gi"), " ");
  }
  resto = resto.replace(/(?:\be\s+)?\b(?:l['’]\s*)?(?:ultima|ultimo)\b/gi, " ");
  resto = resto.replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, "").replace(/\s+/g, " ").trim();
  // Rimuove formule di cortesia finali
  resto = resto.replace(/\s+(?:per favore|grazie|subito|jarvis)$/i, "").trim();
  if (/^(?:e|ma|però|grazie|per favore|ok|va bene|dai|pure)$/i.test(resto)) return "";
  return resto;
}

function applicaModificaAElemento(elemento, modifica) {
  const base = String(elemento || "").trim();
  const mod = String(modifica || "").trim();
  if (!mod) return base;
  if (base.toLowerCase().includes(mod.toLowerCase())) return base;
  return `${base} ${mod}`.replace(/\s+/g, " ").trim();
}

/**
 * Interpreta una frase di seguito mentre una multi-cattura (`fragments`) è in attesa di conferma:
 * - { tipo: "parziale", fragments: [...], indici: [...], modifica } -> esegue SOLO i frammenti selezionati/modificati
 * - { tipo: "tutte", fragments } -> conferma e salva tutti i frammenti
 * - { tipo: "annulla" } -> annulla senza eseguire nulla
 * - { tipo: "cambio-argomento" } -> frase scollegata: chiude l'attesa senza eseguire nulla e lascia proseguire la nuova domanda
 */
export function applicaSeguitoMultiAzione(fragments, frase) {
  const lista = (Array.isArray(fragments) ? fragments : []).map((f) => String(f || "").trim()).filter(Boolean);
  const pulita = normalizzaRispostaVocale(frase);
  if (!lista.length || !pulita) return { tipo: "cambio-argomento" };

  if (RE_TUTTE.test(pulita)) return { tipo: "tutte", fragments: lista };
  if (RE_NESSUNA.test(pulita)) return { tipo: "annulla" };

  const indici = estraiIndici(pulita, lista.length);
  if (indici.length > 0 && (RE_SELEZIONA.test(pulita) || RE_ESCLUDI.test(pulita))) {
    const escludi = RE_ESCLUDI.test(pulita) && !/\b(?:solo|soltanto|unicamente)\b/i.test(pulita);
    const scelti = escludi
      ? lista.map((_, i) => i).filter((i) => !indici.includes(i))
      : indici;
    if (!scelti.length) return { tipo: "annulla" };
    const modifica = escludi ? "" : estraiModifica(pulita);
    const risultanti = scelti.map((i) => applicaModificaAElemento(lista[i], modifica));
    return { tipo: "parziale", fragments: risultanti, indici: scelti, modifica };
  }

  const conf = classificaConfermaVocale(pulita);
  if (conf === "si") return { tipo: "tutte", fragments: lista };
  if (conf === "no") return { tipo: "annulla" };

  return { tipo: "cambio-argomento" };
}

export function chiaveSequenzaAzioni(fragments) {
  return (Array.isArray(fragments) ? fragments : [])
    .map((f) => String(f || "").trim().toLowerCase().replace(/\s+/g, " "))
    .filter(Boolean)
    .join(" || ");
}

/**
 * Guardia anti-duplicati (idempotenza) per sequenze di azioni:
 * impedisce che un doppio clic, un eco vocale o la ripetizione ravvicinata della stessa
 * sequenza crei azioni duplicate. Finestra di default 15 secondi.
 */
export function creaGuardiaAntiDuplicati({ finestraMs = 15000 } = {}) {
  const inCorso = new Set();
  const eseguite = new Map(); // chiave -> timestamp ms

  function pulisci(now) {
    for (const [k, ts] of eseguite.entries()) {
      if (now - ts > finestraMs) eseguite.delete(k);
    }
  }

  return {
    inizia(fragments, now = Date.now()) {
      const chiave = chiaveSequenzaAzioni(fragments);
      if (!chiave) return { consentita: false, motivo: "vuota", chiave: "" };
      pulisci(now);
      if (inCorso.has(chiave)) return { consentita: false, motivo: "in-corso", chiave };
      if (eseguite.has(chiave)) return { consentita: false, motivo: "duplicata", chiave };
      inCorso.add(chiave);
      return { consentita: true, motivo: null, chiave };
    },
    completa(chiave, { successo = true, now = Date.now() } = {}) {
      if (!chiave) return;
      inCorso.delete(chiave);
      if (successo) eseguite.set(chiave, now);
    },
    reset() {
      inCorso.clear();
      eseguite.clear();
    },
  };
}
