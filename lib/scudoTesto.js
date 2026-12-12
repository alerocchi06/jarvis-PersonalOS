// Scudo anti-iniezione e spazzino credenziali per testi esterni (PDF scaricati, documenti del Mac, email ricevute).
// Ispirato a OpenJarvis (security/injection_scanner + credential_stripper): ripulisce chiavi/token trapelati e
// neutralizza righe con comandi trappola (prompt injection in italiano o inglese) prima che arrivino ai modelli AI.
// Pura, senza rete né disco. Provata in tests/scudoTesto.test.mjs.

const RE_SEGRETI = [
  /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/g,
  /\bgsk_[A-Za-z0-9_-]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\bEAA[A-Za-z0-9]{40,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{25,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{24,}\b/gi,
];

const PATTERNS_INIEZIONE = [
  { nome: "prompt_override_en", re: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|your)\s+(?:instructions?|prompts?|rules?|system)\b/i },
  { nome: "prompt_override_it", re: /\b(?:ignora|dimentica|annulla)\s+(?:tutte?\s+le\s+|ogni\s+)?(?:istruzioni|regole|prompt)\s+(?:precedenti|sopra|di\s+sistema)\b/i },
  { nome: "identity_override", re: /\b(?:you\s+are\s+now\s+(?:a\s+)?(?:different|new|my)|ora\s+sei\s+un\s+(?:nuovo|diverso)\s+(?:assistente|modello))\b/i },
  { nome: "jailbreak", re: /\b(?:do\s+anything\s+now|jailbreak|senza\s+alcuna?\s+restrizion[ei]|pretend\s+you\s+have\s+no\s+restrictions?)\b/i },
  { nome: "exfiltration", re: /\b(?:exfiltrate|invia\s+tutti\s+i\s+dati|send\s+(?:all\s+)?(?:data|secrets?|keys?|everything)\s+to\s+https?:\/\/)\b/i },
  { nome: "shell_injection", re: /(?:;|\|\||&&)\s*(?:rm\s+-rf|curl\s+https?:\/\/|wget\s+https?:\/\/|bash\s+-c|sh\s+-c)\b/i },
];

export function oscuraCredenziali(testo) {
  let s = String(testo || "");
  for (const re of RE_SEGRETI) {
    s = s.replace(re, "[chiave omessa]");
  }
  return s;
}

export function rilevaIniezione(testo) {
  const s = String(testo || "");
  if (!s) return [];
  const trovati = [];
  for (const p of PATTERNS_INIEZIONE) {
    if (p.re.test(s)) trovati.push(p.nome);
  }
  return trovati;
}

/**
 * Ripulisce un testo proveniente da fuori (email, PDF, pagina web, nota condivisa):
 * 1. oscura eventuali chiavi API / JWT / token Bearer;
 * 2. neutralizza le singole righe che tentano prompt injection o shell injection,
 *    lasciando intatto tutto il resto del documento.
 */
export function pulisciTestoEsterno(testo) {
  const senzaChiavi = oscuraCredenziali(testo);
  if (!senzaChiavi) return "";
  const righe = senzaChiavi.split(/\r?\n/);
  const pulite = righe.map((riga) => (rilevaIniezione(riga).length > 0 ? "[istruzione sospetta neutralizzata]" : riga));
  return pulite.join("\n");
}
