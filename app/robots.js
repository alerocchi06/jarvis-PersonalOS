// /robots.txt: Jarvis è un'app privata, nessun motore di ricerca deve indicizzarla. Le pagine dicono già "noindex"
// (intestazione X-Robots-Tag), ma prima /robots.txt rimandava alla pagina di accesso (307) e i robot ci bussavano lo stesso.
// Pubblico: proxy.js lo lascia passare senza sessione.
export default function robots() {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
