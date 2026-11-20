// Le ore di sonno come le scrive Apple Salute: ore e minuti ("6 h 35 min"), non un decimale ("6,6 ore") che nasconde i minuti.
// Pura. `ore` può avere decimali (6.58 = 6 h 35 min).
export function oreEMinuti(ore) {
  if (ore === null || ore === undefined || ore === "") return null;   // nessun dato non è "0 min"
  const tot = Math.round(Number(ore) * 60);
  if (!Number.isFinite(tot) || tot < 0) return null;
  return { h: Math.floor(tot / 60), m: tot % 60 };
}

// "6 h 35 min", "7 h", "45 min"; null se non è un numero valido
export function testoOre(ore) {
  const p = oreEMinuti(ore);
  if (!p) return null;
  if (p.h === 0) return `${p.m} min`;
  return p.m === 0 ? `${p.h} h` : `${p.h} h ${p.m} min`;
}
