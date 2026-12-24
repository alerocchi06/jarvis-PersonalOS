// Conferma vocale esplicita ("Human-in-the-loop" parlato: "Procedo? Dimmi sì o no").
// Logica pura: riconosce risposte affermative/negative naturali in italiano e gestisce
// la scadenza di sicurezza (default 30 secondi) senza mai eseguire azioni scadute.

const PULISCI_BORDO = /^[\s,.;:!?¿¡"'«»—-]+|[\s,.;:!?¿¡"'«»—-]+$/g;

const RE_SI = /^(?:(?:ok(?:ay)?|va bene|certo|esatto|perfetto|dai|allora|jarvis|ehi jarvis)[,\s]+)*(?:s[iì]|s[iì][,\s]+(?:grazie|procedi|proceda|vai|vai pure|fallo|confermo|conferma|esegui|salva(?:le|lo|li)?|sposta(?:lo|la)?)|procedi|proceda|vai|vai pure|fallo|confermo|conferma|esegui|accetto|va bene|ok(?:ay)?|d['’]?accordo|certo|esatto|perfetto|salva(?:le|lo|li)?|sposta(?:lo|la)?)(?:[\s,]+(?:pure|grazie|per favore|subito|jarvis|tutte|tutti))*$/i;

const RE_NO = /^(?:(?:jarvis|ehi jarvis|guarda|aspetta)[,\s]+)*(?:no|no[,\s]+(?:grazie|lascia stare|lascia perdere|annulla|non farlo|fermati)|annulla|annullalo|cancella|lascia stare|lascia perdere|non farlo|non procedere|non salvare|non spostare|fermati|ferma|niente|negativo|rifiuto|esci|chiudi)(?:[\s,]+(?:grazie|per favore|jarvis))*$/i;

export function normalizzaRispostaVocale(testo) {
  return String(testo || "")
    .trim()
    .replace(PULISCI_BORDO, "")
    .replace(/\s+/g, " ");
}

/**
 * Classifica una risposta vocale durante una conferma in sospeso:
 * - "si"     -> conferma esplicita
 * - "no"     -> rifiuto/annullamento esplicito
 * - "altro"  -> l'utente ha cambiato discorso o detto una frase ambigua (non confermare mai!)
 */
export function classificaConfermaVocale(testo) {
  const pulito = normalizzaRispostaVocale(testo);
  if (!pulito || pulito.length > 60) return "altro";
  if (RE_NO.test(pulito)) return "no";
  if (RE_SI.test(pulito)) return "si";
  return "altro";
}

export function testoRichiestaConferma(descrizione) {
  const d = String(descrizione || "").trim().replace(/[.?!]+$/, "");
  if (!d) return "Procedo? Dimmi sì o no.";
  return `${d}. Procedo? Dimmi sì o no.`;
}

export function creaAttesaConferma({ descrizione, ttlMs = 30000, now = Date.now() } = {}) {
  const durata = Math.max(5000, Math.min(120000, Number(ttlMs) || 30000));
  return {
    descrizione: String(descrizione || "").trim(),
    creataIl: now,
    scadeIl: now + durata,
  };
}

export function eConfermaAttiva(attesa, now = Date.now()) {
  return Boolean(attesa && typeof attesa.scadeIl === "number" && now <= attesa.scadeIl);
}
