// Reparti della lista della spesa, nell'ordine in cui l'utente gira il
// suo supermercato (deciso da lui, non un ordine "logico" nostro): la
// scheda raggruppa e ordina con questa sequenza, il modello
// (lib/shoppingList.js) deve sceglierne esattamente uno per prodotto. In
// un file a sé perché lo importa anche la scheda nel browser, e
// lib/shoppingList.js porta con sé l'SDK del modello (solo server).
export const SHOPPING_CATEGORIES = ["frutta e verdura", "frigo", "panetteria", "carne", "colazione", "pasta e simili", "pesce"];

// Le voci aggiunte a mano non hanno reparto: finiscono in fondo, sotto
// "altro", invece di essere indovinate.
export const OTHER_CATEGORY = "altro";

// "Verdura libera" (10 nov 2026, su richiesta dell'utente): le verdure a scelta libera / a volontà non vanno in lista della spesa.
// Si riconoscono dal NOME ("verdure", "verdura libera", "insalata a volontà", "ortaggi misti") e solo quando la dieta non dà una
// quantità: "200 g di zucchine" resta, "verdure a scelta libera" no. Vale per il prodotto letto dal modello ({ name, amount }) e per
// le voci già salvate ({ name, quantity }).
const VERDURA_LIBERA = /^(verdur[ae]|ortagg[io]|insalata|contorno)( (libera|libere|libero|liberi|mista|miste|misti|misto|di stagione|a scelta( libera)?|a volont[àa]|cruda|cotta))*$/i;
export function eVerduraLibera(voce) {
  const nome = String(voce?.name || "").trim();
  const senzaQuantita = voce?.amount == null && (voce?.quantity == null || voce.quantity === "");
  return senzaQuantita && VERDURA_LIBERA.test(nome);
}
