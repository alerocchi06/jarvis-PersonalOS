// Il grafico del patrimonio: un punto per giorno, l'ultimo valore di quel giorno. Ogni correzione crea un'istantanea nuova e
// disegnarle tutte faceva uno zig-zag che non diceva niente. points: [{ date (ISO), value }].
const giorno = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));

export function unoAlGiorno(points = []) {
  const per = new Map();
  for (const p of [...points].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) per.set(giorno(p.date), p);
  return [...per.values()];
}
