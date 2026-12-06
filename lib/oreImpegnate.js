// Quante ore di un giorno sono occupate. Gli impegni sovrapposti contano una volta sola e quelli che scavalcano la mezzanotte
// solo per la parte di quel giorno: sommare le durate una per una diceva "31,5 ore su un giorno".
export function oreImpegnate(eventi, giorno) {
  const da = new Date(giorno); da.setHours(0, 0, 0, 0);
  const a = new Date(da); a.setDate(a.getDate() + 1);
  const tratti = (eventi || [])
    .filter((e) => e.end && !e.allDay)
    .map((e) => [Math.max(+new Date(e.start), +da), Math.min(+new Date(e.end), +a)])
    .filter(([i, f]) => f > i)
    .sort((x, y) => x[0] - y[0]);
  let totale = 0, fine = 0;
  for (const [i, f] of tratti) {
    if (f <= fine) continue;
    totale += f - Math.max(i, fine);
    fine = f;
  }
  return totale / 3600000;
}
