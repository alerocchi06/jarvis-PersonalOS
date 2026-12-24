// Pulizia di registri, errori e metriche (Mark XIII.1 · A05):
// evita di salvare domande private integrali, percorsi locali e intestazioni/token di autenticazione.
import { looksSensitive } from "./finanza.js";

const RE_AUTH_HEADER = /\b(authorization|x-mac-secret|x-api-secret|cookie|set-cookie)\s*:\s*(?:bearer\s+)?[^\s,;'"`]+/gi;
const RE_BEARER = /\bbearer\s+[a-zA-Z0-9._~+/-]{8,}=*/gi;
const RE_SECRET_PREFIX = /\b(?:sk-ant-|sk-or-|gsk_|nvapi-|ghp_|AIza)[a-zA-Z0-9._-]{8,}/g;
const RE_PERCORSO = /(?:\/(?:Users|home|private|var|tmp)\/[^\s'"`)\]}]+|[A-Za-z]:\\[^\s'"`)\]}]+)/g;
const RE_IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const RE_CARTA = /\b(?:\d{4}[\s-]?){3}\d{4}\b/g;
const RE_CF = /\b[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z]\b/gi;

function oscuraSensibili(raw) {
  return String(raw || "")
    .replace(RE_AUTH_HEADER, "$1: [segreto omesso]")
    .replace(RE_BEARER, "Bearer [segreto omesso]")
    .replace(RE_SECRET_PREFIX, "[segreto omesso]")
    .replace(RE_PERCORSO, "[percorso omesso]")
    .replace(RE_IBAN, "[IBAN omesso]")
    .replace(RE_CARTA, "[carta omessa]")
    .replace(RE_CF, "[CF omesso]")
    .replace(/\s+/g, " ")
    .trim();
}

export function pulisciVoceRegistro(testo, { sensibile = false, maxLen = 120 } = {}) {
  const s = String(testo || "").trim();
  if (!s) return "";
  if (sensibile || looksSensitive(s)) return "[domanda privata omessa]";
  return oscuraSensibili(s).slice(0, maxLen);
}

export function pulisciErroreLog(err, maxLen = 240) {
  const msg = err instanceof Error ? err.message : String(err || "");
  return oscuraSensibili(msg).slice(0, maxLen);
}

// Per i tempi conserva solo durata, categoria, esito e motore (zero testo utente, percorsi o header).
export function metricaSicura({ categoria = "generico", durataMs = 0, esito = true, motore = "sconosciuto" } = {}) {
  const ms = Number.isFinite(Number(durataMs)) ? Math.max(0, Math.round(Number(durataMs))) : 0;
  return {
    categoria: String(categoria || "generico").slice(0, 40),
    durataMs: ms,
    esito: esito === true || esito === "ok" ? "ok" : "errore",
    motore: String(motore || "sconosciuto").slice(0, 40),
  };
}
