// La F1 a campionato finito (6 dic 2026: "è finito il campionato" e la scheda mostrava solo "Nessuna gara in programma" con un buco).
// Finita = nessuna gara in arrivo, un'ultima gara c'è, e siamo fra novembre e febbraio: fuori da quei mesi un "nessuna gara" è più
// probabilmente un intoppo della fonte che la fine della stagione. Pura, provata (tests/f1Stagione.test.mjs).
export function stagioneFinita({ next, last }, oggi) {
  if (next || !last) return false;
  const mese = Number(String(oggi || "").slice(5, 7));
  return mese === 11 || mese === 12 || mese === 1 || mese === 2;
}
