// Motore AI locale di casa (ispirato a OpenJarvis): collega Ollama, LM Studio,
// MLX Server o llama.cpp sul tuo Mac/Mini PC con validazione SSRF e circuit breaker
// (se il Mini PC è spento, salta subito al cloud in 0 ms per 60 secondi).
export const LOCAL_LLM_MODEL_DEFAULT = "gemma4:12b";
export const LOCAL_COOLDOWN_MS = 60_000;
export const MAX_TENTATIVI_GRATIS_DEFAULT = 2;

// Rileva una risposta troncata o interrotta (B04/B08): se è incompleta nessuna azione può diventare eseguibile.
export function eRispostaIncompleta({ testo = "", finishReason = null } = {}) {
  const s = String(testo || "").trim();
  if (!s) return true;
  if (finishReason === "length" || finishReason === "content_filter" || finishReason === "error") return true;
  // JSON aperto e non chiuso
  if ((s.startsWith("{") && !s.endsWith("}")) || (s.startsWith("[") && !s.endsWith("]"))) return true;
  return false;
}

const HOST_BLOCCATI = new Set(["169.254.169.254", "metadata.google.internal", "0.0.0.0", "[::]"]);

function eHostPrivatoLocale(host) {
  const h = String(host || "").toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".local") || h.endsWith(".ts.net")) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // Tailscale CGNAT
  return false;
}

// Normalizza e controlla l'URL dell'AI locale (compatibile OpenAI /v1).
// Blocca indirizzi metadata cloud, credenziali nell'URL, query e HTTP pubblico.
export function validaUrlIaLocale(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.username || u.password || u.search || u.hash) return null;
  const host = u.hostname.toLowerCase();
  if (!host || HOST_BLOCCATI.has(host)) return null;
  if (u.protocol === "http:") {
    if (!eHostPrivatoLocale(host)) return null;
  } else if (u.protocol !== "https:") {
    return null;
  }
  const path = u.pathname.replace(/\/+$/, "");
  const basePath = path.endsWith("/v1") ? path : `${path}/v1`;
  return `${u.origin}${basePath}`;
}

export function localLlmConfig(env = {}) {
  const baseURL = validaUrlIaLocale(env?.LOCAL_LLM_URL);
  if (!baseURL) return null;
  const model = String(env?.LOCAL_LLM_MODEL || LOCAL_LLM_MODEL_DEFAULT).trim() || LOCAL_LLM_MODEL_DEFAULT;
  const apiKey = String(env?.LOCAL_LLM_API_KEY || "ollama").trim() || "ollama";
  return {
    provider: "locale",
    baseURL,
    apiKey,
    model,
    locale: true,
    privato: env?.LOCAL_LLM_PRIVATE === "1",
  };
}

// Interruttore automatico in memoria: se il Mini PC è spento, evita di aspettare
// il timeout a ogni richiesta per `cooldownMs` millisecondi.
export function creaCircuitoLocale({ cooldownMs = LOCAL_COOLDOWN_MS } = {}) {
  let apertoFino = 0;
  return {
    disponibile({ now = Date.now() } = {}) {
      return now >= apertoFino;
    },
    segnaErrore({ now = Date.now() } = {}) {
      apertoFino = now + cooldownMs;
    },
    segnaOk() {
      apertoFino = 0;
    },
    stato({ now = Date.now() } = {}) {
      const aperto = now < apertoFino;
      return { aperto, riprovaTraMs: aperto ? Math.max(0, apertoFino - now) : 0 };
    },
  };
}

const circuito = creaCircuitoLocale();
export const circuitoLocaleDisponibile = (opts) => circuito.disponibile(opts);
export const segnaLocaleErrore = (opts) => circuito.segnaErrore(opts);
export const segnaLocaleOk = () => circuito.segnaOk();
export const statoCircuitoLocale = (opts) => circuito.stato(opts);

// Verifica in modo leggero se il motore locale (Ollama / MLX / LM Studio) risponde e quali modelli espone.
export async function controllaIaLocale(env = {}, { fetchImpl = fetch, timeoutMs = 2000 } = {}) {
  const cfg = localLlmConfig(env);
  if (!cfg) return { configurata: false, online: false, modello: null, modelli: [], latenzaMs: null };
  const inizio = Date.now();
  try {
    const headers = cfg.apiKey && cfg.apiKey !== "ollama" ? { Authorization: `Bearer ${cfg.apiKey}` } : {};
    const res = await fetchImpl(`${cfg.baseURL}/models`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latenzaMs = Date.now() - inizio;
    if (!res.ok) {
      segnaLocaleErrore();
      return { configurata: true, online: false, modello: cfg.model, modelli: [], latenzaMs, errore: `HTTP ${res.status}` };
    }
    const dati = await res.json().catch(() => ({}));
    const modelli = Array.isArray(dati?.data) ? dati.data.map((m) => m?.id).filter(Boolean).slice(0, 12) : [];
    segnaLocaleOk();
    return { configurata: true, online: true, modello: cfg.model, modelli, latenzaMs };
  } catch (err) {
    segnaLocaleErrore();
    return {
      configurata: true,
      online: false,
      modello: cfg.model,
      modelli: [],
      latenzaMs: Date.now() - inizio,
      errore: err?.name === "TimeoutError" ? "timeout" : "non raggiungibile",
    };
  }
}
