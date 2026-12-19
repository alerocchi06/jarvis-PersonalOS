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

// Le voci aggiunte a mano (da app, WhatsApp o Telegram) non provengono dai pasti della dieta (parts vuoto o assente).
export function eVoceManualeSpesa(voce) {
  if (!voce || typeof voce.name !== "string" || !voce.name.trim()) return false;
  return !Array.isArray(voce.parts) || voce.parts.length === 0;
}

// Conserva le voci aggiunte a mano ancora da comprare quando si rigenera la lista dalla dieta, senza duplicati.
export function unisciSpesaConManuali(nuovaLista = [], vecchiaLista = []) {
  const base = Array.isArray(nuovaLista) ? [...nuovaLista] : [];
  if (!Array.isArray(vecchiaLista) || vecchiaLista.length === 0) return base;
  const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  const visti = new Set(base.map((i) => norm(i?.name)).filter(Boolean));
  for (const item of vecchiaLista) {
    if (!eVoceManualeSpesa(item) || item.bought || item.inactive) continue;
    const chiave = norm(item.name);
    if (!chiave || visti.has(chiave)) continue;
    visti.add(chiave);
    base.push(item);
  }
  return base;
}
