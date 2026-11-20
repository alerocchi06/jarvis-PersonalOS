"use client";

// Nascondere temporaneamente una card informativa (Sport, F1 — non tutte:
// solo quelle che ha senso spegnere per un periodo, es. F1 in inverno o
// Sport durante la sosta estiva). Solo locale (localStorage), non un dato
// del profilo: è una preferenza del dispositivo, non vale la pena
// sincronizzarla tra istanze collegate né portarla nel backup.
const KEY = "jarvis:hidden-cards";

export function readHiddenCards() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isCardHidden(id) {
  return readHiddenCards().includes(id);
}

export function setCardHidden(id, hidden) {
  const current = readHiddenCards();
  const next = hidden ? [...new Set([...current, id])] : current.filter((x) => x !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  if (typeof window !== "undefined") window.dispatchEvent(new Event(KEY));
}
