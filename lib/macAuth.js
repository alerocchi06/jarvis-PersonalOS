import crypto from "crypto";

// Il programma sul Mac si presenta con un segreto suo (MAC_SECRET), non con
// la sessione dell'app. Senza MAC_SECRET impostato resta chiuso. Confronto a
// tempo costante.
export function macAllowed(request) {
  const expected = process.env.MAC_SECRET;
  // Un segreto corto si indovina: sotto i 32 caratteri le rotte restano chiuse.
  if (!expected || expected.length < 32) return false;
  const given = request.headers.get("x-mac-secret") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
