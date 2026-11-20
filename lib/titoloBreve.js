// Accorcia i titoli lunghi degli eventi di Formula 1 ("🏎 FORMULA 1 HEINEKEN LAS VEGAS GRAND PRIX 2026 - Practice 1" →
// "F1 Las Vegas · Practice 1"). Pura. Un titolo che non è di F1 resta com'è.
const SPONSOR = /\b(HEINEKEN|ARAMCO|ROLEX|PIRELLI|LENOVO|QATAR AIRWAYS|ETIHAD AIRWAYS|EMIRATES|GULF AIR|MSC CRUISES|CRYPTO\.COM|AWS|STC|LOUIS VUITTON|MSC|QATAR|ETIHAD|GULF|AIRWAYS|CRUISES|AIR|BWT|MOET|GRAND|CHANDON|SHELL|DHL|MARTINI|HEINEKEN)\b/gi;

export function titoloBreve(titolo) {
  const t = String(titolo || "");
  const m = t.match(/FORMULA 1\s+(.+?)\s+(?:GRAND PRIX|GP)\s*(?:\d{4})?\s*[-–]\s*(.+)$/i);
  if (!m) return t;
  const luogo = m[1].replace(SPONSOR, " ").replace(/\s+/g, " ").trim() || m[1];
  const bello = luogo.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return `F1 ${bello} · ${m[2].trim()}`;
}
