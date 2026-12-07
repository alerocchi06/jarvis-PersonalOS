import { NextResponse } from "next/server";
import { readSessionExpiry, sessionNeedsRenewal, createSessionCookieValue, improntaDelCookie, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS, timingSafeEqual } from "@/lib/auth";
import { improntaAttuale } from "@/lib/sessioneImpronta";

// Protegge tutte le rotte tranne quelle che per costruzione non possono
// portare né il cookie né il segreto: il login (altrimenti non potresti mai
// entrare), le sue API, il webhook di Telegram (bussa Telegram, non tu), i
// cron (bussa la piattaforma di hosting), /api/mac (bussa il programma sul
// tuo Mac, con un segreto suo — vedi lib/macAuth.js), /api/siri (il Comando rapido
// dell'iPhone, con SIRI_TOKEN) e /api/link/ping insieme a ogni
// rotta di sincronizzazione (/api/link/*-sync — debiti, appuntamenti,
// task, e quelle che verranno) — bussa un altro Jarvis collegato, non
// questa istanza. Ognuna di queste si protegge da sola, con il proprio
// segreto — vedi i commenti nelle rispettive rotte.
const EXCLUDED_PREFIXES = ["/login", "/api/auth", "/api/telegram/webhook", "/api/whatsapp/webhook", "/api/cron", "/api/link/ping", "/api/phone/turn", "/api/phone/status", "/api/widget", "/api/mcp", "/api/mac", "/api/siri", "/privacy", "/informazioni"];

function isExcluded(pathname) {
  if (pathname.startsWith("/api/link/") && pathname.endsWith("-sync")) return true;
  return EXCLUDED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

// Le uniche rotte pensate per essere chiamate da fuori senza una sessione
// vera — una Scorciatoia sul telefono, l'app Health Auto Export — sono
// queste due: il segreto API le apre, non l'intero sito. Quel segreto
// vive nella configurazione di un'app di terze parti sul telefono, non
// protetto quanto una password ricordata a mente — se finisse nelle mani
// sbagliate, il danno resta "può creare una cattura o mandare un dato di
// salute", mai "può scaricare il backup, leggere o cancellare tutto il
// resto". Ogni altra rotta accetta solo il cookie di sessione vero.
const API_SECRET_ALLOWED_PATHS = ["/api/capture", "/api/health/import"];

function apiSecretAllowsPath(pathname) {
  // Percorso esatto: le sotto-rotte (undo, move, split, force) le usa solo
  // l'interfaccia, con il cookie di sessione, e non devono aprirsi al segreto.
  return API_SECRET_ALLOWED_PATHS.includes(pathname);
}

function newNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Un nonce diverso a ogni richiesta, non un elenco fisso di hash: gli
// script che Next genera lui stesso (l'idratazione della pagina) portano
// dati diversi a ogni apertura, un hash calcolato in anticipo non
// combacerebbe mai. 'strict-dynamic' fa sì che uno script caricato da uno
// script già autorizzato dal nonce (i pezzi della pagina, caricati a
// cascata da Next) erediti la fiducia, senza doverli elencare uno per
// uno — è il modo raccomandato da Next.js stesso per una CSP rigida con
// l'App Router. Il nonce arriva alla pagina (app/layout.js, i suoi due
// <script> propri) tramite l'intestazione x-nonce sulla RICHIESTA, non
// solo sulla risposta: legge lì con headers() da "next/headers".
// Le uniche chiamate che il browser fa DIRETTAMENTE a un indirizzo esterno
// (non passando da /api/*, dove sarebbe il server a farle): il meteo del
// saluto (lib/useWeather.js) chiede a Open-Meteo, senza chiave né server
// in mezzo — un servizio gratuito pensato apposta per essere chiamato così.
// Tutto il resto (Gmail, Telegram, Anthropic, OpenAI, TheSportsDB...) lo
// chiama il server da una rotta /api/, mai il browser: quelle non
// compaiono qui perché per la CSP sono già "self".
// api.openai.com: solo per la conversazione vocale in tempo reale (WebRTC),
// il browser vi manda l'offerta di collegamento con un permesso temporaneo.
const EXTERNAL_CONNECT_SRC = "https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.openai.com";

function buildCsp(nonce) {
  // In sviluppo (npm run dev) Next inietta lo script del suo stesso
  // ricaricamento a caldo (HMR) fuori da questo meccanismo di nonce — una
  // CSP rigida qui romperebbe solo il lavoro di chi sviluppa in locale,
  // senza proteggere nessun utente vero (il sito non è ancora online).
  // "'unsafe-eval'" serve solo a Turbopack/webpack in sviluppo, mai in
  // produzione.
  if (process.env.NODE_ENV !== "production") {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self'",
      `connect-src 'self' ws: ${EXTERNAL_CONNECT_SRC} ${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}`,
      // blob: oltre a 'self': l'audio della voce (ElevenLabs) arriva come
      // blob generato nel browser (URL.createObjectURL), non un file
      // servito da "self" — senza, il browser lo blocca in silenzio e la
      // voce non si sente mai, scoperto solo ascoltando davvero.
      "media-src 'self' blob:",
      "worker-src 'self'",
    ].join("; ");
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // style-src resta con 'unsafe-inline': gli stili dinamici (colori dei
    // grafici, altezze delle barre) sono valori calcolati a ogni scheda,
    // non testo fisso a cui dare un nonce senza riscrivere quelle schede.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src 'self' ${EXTERNAL_CONNECT_SRC} ${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}`,
    "media-src 'self' blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const nonce = newNonce();
  const csp = buildCsp(nonce);

  // Il nonce va anche sulla richiesta che Next userà per disegnare la
  // pagina (non solo sulla risposta che torna al browser) — app/layout.js
  // lo rilegge da qui per marcare i suoi due <script> come fidati.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const nextInit = { request: { headers: requestHeaders } };

  let response;

  if (isExcluded(pathname)) {
    response = NextResponse.next(nextInit);
  } else {
    const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    // l'impronta della password (lib/sessioneImpronta.js): un cookie di prima di un cambio di password non vale più
    let impronta = cookieValue ? await improntaAttuale() : null;
    let sessionExpiresAt = await readSessionExpiry(cookieValue, impronta);
    // firma giusta ma impronta diversa da quella in memoria: forse è cambiata un attimo fa (cookie appena emesso). Si rilegge e si riprova.
    if (sessionExpiresAt === null && impronta !== null && (await readSessionExpiry(cookieValue, null)) !== null) {
      impronta = await improntaAttuale({ fresca: true });
      sessionExpiresAt = await readSessionExpiry(cookieValue, impronta);
    }
    const hasValidCookie = sessionExpiresAt !== null;

    // Le rotte API accettano in alternativa un segreto in intestazione, per
    // l'accesso da script o dispositivi che non hanno un cookie di sessione
    // (es. una futura Scorciatoia iOS).
    const apiSecret = process.env.API_SECRET;
    const headerSecret = request.headers.get("x-api-secret");
    const hasValidApiSecret =
      Boolean(apiSecret) && Boolean(headerSecret) && timingSafeEqual(headerSecret, apiSecret) && apiSecretAllowsPath(pathname);

    if (hasValidCookie || hasValidApiSecret) {
      response = NextResponse.next(nextInit);
      // Sessione scorrevole — vedi sessionNeedsRenewal in lib/auth.js.
      if (hasValidCookie && sessionNeedsRenewal(sessionExpiresAt)) {
        response.cookies.set(SESSION_COOKIE_NAME, await createSessionCookieValue(impronta ?? improntaDelCookie(cookieValue)), SESSION_COOKIE_OPTIONS);
      }
    } else if (pathname.startsWith("/api/")) {
      response = NextResponse.json({ error: "non autorizzato" }, { status: 401 });
    } else {
      response = NextResponse.redirect(new URL("/login", request.url));
    }
  }

  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

// icon, apple-icon e manifest.webmanifest restano fuori: sono l'icona e il
// nome dell'app per "Aggiungi alla schermata Home" su iPhone — Safari deve
// poterli leggere anche senza sessione, non c'è niente di sensibile dentro.
// sw.js per lo stesso motivo, ma per una ragione più concreta: senza
// questo veniva rediretto a /login (307) come qualunque altra pagina, e un
// Service Worker registrato su un redirect non è valido — il browser
// scarta la registrazione in silenzio. Scoperto solo dopo il deploy,
// controllando la risposta vera con curl.
export const config = {
  // robots.txt pubblico: i motori di ricerca leggono "non indicizzare niente" invece di essere mandati all'accesso
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|offline-regole.js|robots.txt).*)"],
};
