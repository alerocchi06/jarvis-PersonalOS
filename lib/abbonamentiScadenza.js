import { detectSubscriptions } from "./subscriptions.js";
import { getTodayKey } from "./date.js";

// Calcola quali abbonamenti hanno nextDate entro N giorni (default 7).
// Restituisce array di oggetti con: descrizione, nextDate, importo, when (oggi/domani/tra N giorni), days (numero giorni >= 0).
// `oggi` è opzionale: se omesso usa getTodayKey().
export function abbonamentiInScadenza(expenses, giorni = 7, oggi = null) {
  const oggiEffettivo = oggi && typeof oggi === "string" && /^\d{4}-\d{2}-\d{2}$/.test(oggi)
    ? oggi
    : getTodayKey();

  const { subscriptions } = detectSubscriptions(expenses, oggiEffettivo);

  if (!subscriptions.length) return [];

  return subscriptions
    .map((s) => {
      const days = Math.round((Date.parse(`${s.nextDate}T12:00:00Z`) - Date.parse(`${oggiEffettivo}T12:00:00Z`)) / 86400000);
      if (days <= 0 || days > giorni) return null; // solo da domani fino a N giorni: serve preavviso per disdire
      const when = days === 1 ? "domani" : `tra ${days} giorni`;
      const rif = `abbonamento-${s.description}-${s.nextDate}`;
      return {
        descrizione: s.description,
        nextDate: s.nextDate,
        importo: s.amount,
        when,
        days,
        rif,
      };
    })
    .filter(Boolean);
}

/**
 * Filtra gli abbonamenti in scadenza rimuovendo quelli già avvisati.
 * @param {Array} inScadenza - Array da abbonamentiInScadenza (con campo rif)
 * @param {Set<string>} rifGiaAvvisati - Set di rif già notificati (es. da readRifRecenti)
 * @returns {Array} Solo gli abbonamenti DA avvisare (non ancora notificati)
 */
export function abbonamentiDaAvvisare(inScadenza, rifGiaAvvisati) {
  if (!inScadenza?.length) return [];
  const gia = rifGiaAvvisati instanceof Set ? rifGiaAvvisati : new Set(rifGiaAvvisati || []);
  return inScadenza.filter((a) => {
    // Se manca rif, non possiamo deduplicare -> includiamo per sicurezza
    if (!a.rif) return true;
    return !gia.has(a.rif);
  });
}