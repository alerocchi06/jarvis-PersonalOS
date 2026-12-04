// Intestazioni di sicurezza di base — Vercel forza già HTTPS su *.vercel.app
// (nella lista di preload HSTS dei browser), ma qui il resto: niente
// iframe di terzi che incornicino Jarvis (clickjacking), niente indovinare il
// tipo di un file dal contenuto, meno informazioni nel Referer verso siti
// esterni (link "apri in mappe"), e i sensori del telefono (fotocamera per
// gli scontrini, microfono per la cattura vocale) concessi solo a Jarvis
// stesso, mai a un sito che lo incornicasse.
// La Content-Security-Policy vera e propria (con il nonce, diverso a ogni
// apertura) la mette proxy.js — qui non può: queste intestazioni sono
// fisse, decise una volta sola, non per singola richiesta. Il resto,
// invece, non cambia mai da una richiesta all'altra, quindi resta qui.
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), bluetooth=()" },
  // dic 2026: una finestra aperta da un altro sito non può più tenere un riferimento a Jarvis (e viceversa). Il collegamento a
  // Google è un redirect, non un popup: non ne risente.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // L'ambiente di prova (npm run dev:prova, USER_ID=prova) costruisce in una cartella sua: due `next dev` nella stessa cartella
  // si pesterebbero i piedi.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // niente "x-powered-by: Next.js": dire con cosa è fatto il sito aiuta solo chi cerca falle note
  poweredByHeader: false,
  // Quale app si sta costruendo (jarvis, profilo2, profilo3): sempre scritta nel codice al momento della build, anche quando su Vercel
  // la variabile non c'è (Jarvis). Così le parti di un'app sola si possono scegliere alla build e quelle delle altre non
  // finiscono nel codice scaricato (Fase 3, intervento 3: la Home di Profilo2 non viaggia più dentro Jarvis).
  env: { NEXT_PUBLIC_APP: process.env.NEXT_PUBLIC_APP || "jarvis" },
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
