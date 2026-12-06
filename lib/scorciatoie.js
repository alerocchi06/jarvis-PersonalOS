// Le scorciatoie da tastiera sul computer (6 dic 2026, "non funzionano le shortcut"). Prima volevano ⌘: ⌘N e ⌘1…⌘8 sono del browser
// (nuova finestra, cambio scheda) e a Jarvis spesso non arrivavano, e i numeri scritti in barra non erano quelli veri. Adesso un tasto solo,
// come in Gmail e Linear: 1…9 le sezioni nell'ordine della barra, K o / i comandi, N scrivi, J Jarvis, virgola le impostazioni.
// Mentre si scrive in un campo i tasti restano lettere. ⌘K e ⌘J continuano a funzionare. Pura, provata (tests/scorciatoie.test.mjs).

// le schermate che su Jarvis non stanno nella barra laterale del computer (si aprono dai comandi, da Task e dalla Modalità Jarvis)
export const FUORI_BARRA = ["agenti", "review"];

export function azioneTasto({ key, metaKey = false, ctrlKey = false, altKey = false, shiftKey = false }, { scrivendo = false, sezioni = [] } = {}) {
  const k = String(key || "").toLowerCase();
  if (metaKey || ctrlKey) {
    if (altKey || shiftKey) return null;
    if (k === "k") return { tipo: "comandi" };
    if (k === "j") return { tipo: "jarvis" };
    return null;
  }
  if (altKey || scrivendo) return null;
  if (k === "k" || k === "/") return { tipo: "comandi" };
  if (k === "n") return { tipo: "scrivi" };
  if (k === "j") return { tipo: "jarvis" };
  if (k === ",") return { tipo: "sezione", id: "settings" };
  const n = /^[1-9]$/.test(k) ? Number(k) : 0;
  return n && sezioni[n - 1] ? { tipo: "sezione", id: sezioni[n - 1] } : null;
}
