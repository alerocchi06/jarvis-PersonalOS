// Un "piano": un obiettivo grande ("preparami la sessione d'esami") spezzato in 2-8 passi,
// ognuno scritto come una frase di cattura con la sua scadenza. L'Esecutore lo PROPONE
// (un solo tocco di Conferma li registra tutti, uno dopo l'altro, dalla cattura di sempre).
// Qui la parte pura: controllo dell'input e testo da mostrare.
export const MIN_PASSI = 2;
export const MAX_PASSI = 8;

export function validatePiano(args) {
  const titolo = typeof args?.titolo === "string" ? args.titolo.trim().slice(0, 80) : "";
  const passi = Array.isArray(args?.passi) ? args.passi : [];
  const frasi = passi.map((p) => (typeof p === "string" ? p : p?.frase)).filter((f) => typeof f === "string").map((f) => f.trim().slice(0, 200)).filter(Boolean);
  if (!titolo || frasi.length < MIN_PASSI || frasi.length > MAX_PASSI) return null;
  return { titolo, frasi };
}

export function describePiano({ titolo, frasi }) {
  return `Piano «${titolo}» — ${frasi.length} passi:\n${frasi.map((f, i) => `${i + 1}. ${f}`).join("\n")}`;
}
