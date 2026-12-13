// Ore silenziose notturne (23:00–07:00 nel fuso dell'utente): di notte le notifiche di routine
// (ricerche, offerte, incarichi, automazioni, riepiloghi) si salvano nella pagina Notifiche senza
// far vibrare telefono o WhatsApp. Passano sempre solo vere emergenze (mail urgenti e biglietti/check-in).
// Pura: niente rete né database.
import { getTimezone } from "./date.js";

export const TIPI_NOTTURNI_AMMESSI = new Set(["posta_urgente", "biglietto"]);

export function oraLocaleDi(adesso = new Date(), timeZone = getTimezone()) {
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hour12: false,
  }).format(adesso instanceof Date ? adesso : new Date(adesso));
  const h = Number(s);
  return h === 24 ? 0 : h;
}

export function eNotteSilenziosa(adesso = new Date(), { inizio = 23, fine = 7, timeZone = getTimezone() } = {}) {
  const ora = oraLocaleDi(adesso, timeZone);
  if (!Number.isFinite(ora)) return false;
  return inizio > fine ? (ora >= inizio || ora < fine) : (ora >= inizio && ora < fine);
}

export function deveSilenziareDiNotte(tipo, adesso = new Date(), opts = {}) {
  if (TIPI_NOTTURNI_AMMESSI.has(tipo)) return false;
  return eNotteSilenziosa(adesso, opts);
}
