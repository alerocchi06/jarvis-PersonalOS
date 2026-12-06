// La F1 a campionato finito (6 dic 2026: "è finito il campionato" e la scheda mostrava solo "Nessuna gara in programma" con un buco).
// Finita = nessuna gara in arrivo, un'ultima gara c'è, e siamo fra novembre e febbraio: fuori da quei mesi un "nessuna gara" è più
// probabilmente un intoppo della fonte che la fine della stagione. Pura, provata (tests/f1Stagione.test.mjs).
export function stagioneFinita({ next, last }, oggi) {
  if (next || !last) return false;
  const mese = Number(String(oggi || "").slice(5, 7));
  return mese === 11 || mese === 12 || mese === 1 || mese === 2;
}

// Il riquadro di un campionato in Oggi (7 dic 2026): si nasconde a campionato fermo e torna da solo a un mese dalla prima gara o
// partita. Fermo = il prossimo appuntamento è oltre GIORNI_RITORNO, oppure non ce n'è e siamo nei mesi di pausa. Senza dati si
// mostra (un intoppo della fonte non deve far sparire niente).
export const GIORNI_RITORNO = 30;
export const PAUSA_F1 = [11, 12, 1, 2];
export const PAUSA_CALCIO = [6, 7, 8];

export function campionatoFermo(dati, oggi, mesiDiPausa) {
  if (!dati) return false;
  const giorno = String(dati.next?.date || "").slice(0, 10);
  if (giorno) return (Date.parse(`${giorno}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000 > GIORNI_RITORNO;
  return Boolean(dati.last) && mesiDiPausa.includes(Number(String(oggi).slice(5, 7)));
}
