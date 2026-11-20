// L'indirizzo di un altro Jarvis arriva da fuori (il ping di un peer, il
// campo digitato in Impostazioni) e il server ci fa poi delle fetch: senza
// controlli basterebbe scriverci http://169.254.169.254 o un host interno
// per far partire richieste dal nostro server verso la rete di casa o i
// metadati del cloud. Qui si accettano solo indirizzi https pubblici.
//
// Limite dichiarato: guarda il nome scritto, non quello a cui il DNS lo
// risolve — chi controlla un dominio può farlo puntare a un IP interno.
// Per un collegamento tra due istanze tue è un compromesso accettabile.

const PRIVATE_V4 = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

export function normalizePeerUrl(input) {
  if (typeof input !== "string" || input.length > 300) return null;
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (host.startsWith("[") || host.includes(":")) return null; // IPv6 letterale
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && PRIVATE_V4.some((re) => re.test(host))) return null;
  if (!host.includes(".")) return null;
  return url.origin;
}
