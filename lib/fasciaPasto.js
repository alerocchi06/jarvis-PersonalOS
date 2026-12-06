// In che fascia sta un pasto (Colazione, Pranzo, Merenda, Cena) nel Diario del Cibo. Pura, provata (tests/fasciaPasto.test.mjs).
// Prima conta il pasto della dieta da cui viene (dietMealKey): l'utente segnava la colazione dopo mezzanotte e finiva comunque giusta
// (6 dic 2026, "i pasti finiscono tutti in Colazione"). Senza dieta si guarda l'ora; dopo mezzanotte e fino alle 5 è ancora la cena.
export function fasciaPasto(pasto) {
  const k = String(pasto?.dietMealKey || "").toLowerCase();
  if (k === "colazione") return "colazione";
  if (k === "pranzo") return "pranzo";
  if (k === "cena") return "cena";
  if (k.includes("spuntino") || k.includes("merenda")) return "spuntino";
  const h = pasto?.time ? new Date(pasto.time).getHours() : NaN;
  if (Number.isNaN(h)) return "spuntino";
  if (h < 5) return "cena";
  if (h < 11) return "colazione";
  if (h < 15) return "pranzo";
  if (h < 19) return "spuntino";
  return "cena";
}
