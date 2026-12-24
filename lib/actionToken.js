// Le azioni che un agente PROPONE (registra questo, completa quel task)
// partono solo dopo il tuo tocco su "Conferma". Il tocco manda indietro un
// gettone firmato dal server con AUTH_SECRET: dentro c'è cosa fare e fino a
// quando vale (10 minuti). Nessuno può inventarne uno, cambiarne il
// contenuto o riusarlo dopo la scadenza. Niente database: il gettone è la
// proposta. Pura (Web Crypto), così si prova con i test.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const ACTION_TTL_MS = 10 * 60 * 1000;
// Stessa chiave (AUTH_SECRET) del cookie di sessione: il prefisso fa sì che una
// firma dell'una non valga mai per l'altra, qualunque cambio futuro ai formati.
const DOMAIN = "jarvis-action-v1:";

function toB64Url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// action = { kind, args, testo } — `testo` è la frase che vedi sul pulsante.
export async function signAction(secret, action, { now = Date.now(), ttlMs = ACTION_TTL_MS, userId = null } = {}) {
  if (!secret) throw new Error("segreto mancante");
  const jti = typeof action?.jti === "string" && action.jti ? action.jti : crypto.randomUUID();
  const payload = { ...action, jti, exp: now + ttlMs };
  if (typeof userId === "string" && userId) payload.uid = userId;
  const body = toB64Url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmacHex(secret, DOMAIN + body)}`;
}

// Restituisce l'azione se la firma regge, non è scaduta e appartiene al profilo atteso, altrimenti null.
export async function verifyAction(secret, token, { now = Date.now(), userId = null } = {}) {
  if (!secret || typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const body = token.slice(0, dot);
  if (!equal(token.slice(dot + 1), await hmacHex(secret, DOMAIN + body))) return null;
  try {
    const action = JSON.parse(dec.decode(fromB64Url(body)));
    if (!action || typeof action.exp !== "number" || now > action.exp) return null;
    if (userId || action.uid) {
      if (!userId || action.uid !== userId) return null;
    }
    return action;
  } catch {
    return null;
  }
}

// Registro monouso in memoria: impedisce che un doppio tocco o un retry esegua
// due volte lo stesso gettone (email duplicate, spese/debiti doppi).
export function creaRegistroMonouso({ max = 500 } = {}) {
  const usati = new Map();
  function pulisci(now) {
    for (const [k, exp] of usati) {
      if (exp <= now) usati.delete(k);
    }
    let guard = 0;
    while (usati.size >= max && guard++ < max + 5) {
      const primo = usati.keys().next().value;
      if (primo === undefined) break;
      usati.delete(primo);
    }
  }
  return {
    consuma(token, exp, { now = Date.now() } = {}) {
      if (typeof token !== "string" || !token || !Number.isFinite(exp)) return false;
      pulisci(now);
      if (usati.has(token)) return false;
      usati.set(token, exp);
      return true;
    },
    size() { return usati.size; },
  };
}

const registroAzione = creaRegistroMonouso();
export const consumaTokenAzione = (token, exp, opts) => registroAzione.consuma(token, exp, opts);
