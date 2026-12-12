// Il cancello a password singola (Parte 3, Percorso Completo). Usa la Web
// Crypto API (crypto.subtle) invece di "node:crypto": proxy.js può girare
// anche su runtime che non supportano i moduli nativi di Node — questo modo
// funziona identico lì e nelle rotte API normali.

const COOKIE_NAME = "jarvis_session";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 giorni

async function getKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET mancante in .env.local");
  const enc = new TextEncoder();
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(value) {
  const key = await getKey();
  const enc = new TextEncoder();
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(value));
  return toHex(signature);
}

// Confronto a tempo costante: una password lunga non basta se il confronto
// stesso lascia trapelare, dai tempi di risposta, quanti caratteri sono
// giusti. Niente early-return sulla prima differenza.
export function timingSafeEqual(a, b) {
  const strA = String(a);
  const strB = String(b);
  const len = Math.max(strA.length, strB.length, 1);
  let diff = strA.length === strB.length ? 0 : 1;
  for (let i = 0; i < len; i++) {
    diff |= (strA.charCodeAt(i) || 0) ^ (strB.charCodeAt(i) || 0);
  }
  return diff === 0;
}

// impronta (dic 2026, lib/sessioneImpronta.js): l'impronta della password attuale, firmata insieme alla scadenza
// ("scadenza~impronta.firma"). Vuota = il formato di prima ("scadenza.firma"), così i cookie già emessi restano validi.
export async function createSessionCookieValue(impronta = "") {
  const expiresAt = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = impronta ? `${expiresAt}~${impronta}` : String(expiresAt);
  const signature = await sign(payload);
  return `${payload}.${signature}`;
}

export async function verifySessionCookieValue(value, impronta) {
  return (await readSessionExpiry(value, impronta)) !== null;
}

/** L'impronta scritta dentro un cookie (già verificato): "" per i cookie del formato di prima. */
export function improntaDelCookie(value) {
  const payload = String(value || "").slice(0, String(value || "").lastIndexOf("."));
  return payload.includes("~") ? payload.slice(payload.indexOf("~") + 1) : "";
}

// La scadenza dentro il cookie, se firma e data reggono — null altrimenti.
// Serve al cancello per sapere non solo "vale?", ma "per quanto ancora?".
// impronta: quella attuale (stringa) → il cookie deve portare proprio quella, o è di prima di un cambio di password;
// null/undefined → non la si conosce (database irraggiungibile): vale solo la firma.
export async function readSessionExpiry(value, impronta) {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot === -1) return null;
  const payload = value.slice(0, dot);
  const signature = value.slice(dot + 1);
  const expected = await sign(payload);
  if (!timingSafeEqual(signature, expected)) return null;
  const [scadenza, delCookie = ""] = payload.split("~");
  if (typeof impronta === "string" && !timingSafeEqual(delCookie, impronta)) return null;
  const expiresAt = Number(scadenza);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return null;
  return expiresAt;
}

// La sessione durava 30 giorni fissi dal login: ogni mese l'app sul
// telefono buttava fuori e chiedeva la password, anche a chi la usa ogni
// giorno. Ora scorre: se al passaggio dal cancello ne è già stata
// consumata più di una settimana, il cookie si riemette per altri 30
// giorni. Chi la usa resta dentro; un telefono fermo un mese scade lo
// stesso, come prima. Non a ogni richiesta (una firma HMAC in più per
// ogni chiamata API per niente): solo oltre la soglia.
const RENEW_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function sessionNeedsRenewal(expiresAt) {
  return expiresAt - Date.now() < MAX_AGE_SECONDS * 1000 - RENEW_AFTER_MS;
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  maxAge: MAX_AGE_SECONDS,
  path: "/",
};

export const SESSION_COOKIE_NAME = COOKIE_NAME;

// La password vera e propria (Parte 3) resta in DASHBOARD_PASSWORD finché
// nessuno la cambia mai — il giorno in cui la si reimposta (vedi
// app/api/auth/reset-password), la nuova va salvata da qualche parte che
// l'app possa scrivere da sola: un database, non una variabile d'ambiente
// (quella richiederebbe accedere a Vercel a mano). Sale casuale +
// PBKDF2/SHA-256, Web Crypto pura come il resto di questo file — nessuna
// libreria esterna di hashing.
const PBKDF2_ITERATIONS = 210000;

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toHex(arr.buffer);
}

async function deriveHex(password, saltHex) {
  const enc = new TextEncoder();
  const saltBytes = new Uint8Array(saltHex.match(/.{2}/g).map((b) => parseInt(b, 16)));
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return toHex(bits);
}

// Formato salvato: "saltEsadecimale:hashEsadecimale" — un solo campo di
// testo, comodo da tenere in una colonna sola.
export async function hashPassword(password) {
  const salt = randomHex(16);
  const hash = await deriveHex(password, salt);
  return `${salt}:${hash}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string" || !stored.includes(":")) return false;
  const [salt, expectedHash] = stored.split(":");
  const hash = await deriveHex(password, salt);
  return timingSafeEqual(hash, expectedHash);
}

// Il codice di reset mandato su Telegram (8 cifre: chiunque può chiederne uno nuovo ogni 2 minuti, con 6 cifre i
// 5 tentativi per codice, ripetuti per settimane, davano una probabilità vera di indovinarlo) — salvato in hash come
// la password, mai in chiaro, con lo stesso confronto a tempo costante.
export function generateResetCode() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(10000000 + (arr[0] % 90000000));
}

export async function hashResetCode(code) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(code));
  return toHex(digest);
}
