// La casa reagisce a quello che fai (10 nov 2026): un task chiuso fa festa all'ufficio agenda, un pasto segnato o un'abitudine
// fatta all'ospedale (salute), un esercizio segnato in palestra al campo (sport). Confronta due "fotografie" dei numeri di oggi: la prima volta (prima === null) non festeggia
// niente, così all'apertura della Home non parte una festa per cose fatte ore fa. Pura: nessuna lettura, nessun tempo.
export function reazioniCasa(prima, adesso) {
  if (!prima || !adesso) return [];
  const su = (k) => Number(adesso[k] || 0) > Number(prima[k] || 0);
  const chi = [];
  if (su("taskFatti")) chi.push("pianificatore");
  if (su("pasti") || su("abitudiniFatte")) chi.push("salute");
  if (su("allenamenti")) chi.push("sport");
  return chi;
}
