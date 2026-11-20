import crypto from "crypto";

// Il widget sul telefono non ha il cookie di accesso: si presenta con un
// codice a parte, in sola lettura (WIDGET_TOKEN), nell'indirizzo (?t=) o
// nell'intestazione x-widget-token. Se il codice non è impostato, l'accesso
// è chiuso del tutto.
export function widgetAllowed(request) {
  const expected = process.env.WIDGET_TOKEN;
  if (!expected) return false;
  const given = request.headers.get("x-widget-token") || new URL(request.url).searchParams.get("t") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
