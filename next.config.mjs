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
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
