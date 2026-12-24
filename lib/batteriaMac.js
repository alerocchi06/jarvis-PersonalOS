// Stato batteria del Mac ricevuto dal ponte nativo (IOKit):
// sotto il 20% senza caricatore attiva il tema di allarme rosso/ambra stile Iron Man.
// Logica pura: zero rete, zero AI.

export const SOGLIA_ALLARME_BATTERIA = 20;

export function statoBatteria(dato, soglia = SOGLIA_ALLARME_BATTERIA) {
  if (!dato || typeof dato.percentuale !== "number" || !Number.isFinite(dato.percentuale)) {
    return null;
  }
  const percentuale = Math.max(0, Math.min(100, Math.round(dato.percentuale)));
  const inCarica = Boolean(dato.inCarica);
  const limite = Math.max(5, Math.min(50, Number(soglia) || SOGLIA_ALLARME_BATTERIA));
  const allarme = !inCarica && percentuale < limite;
  const livello = allarme ? (percentuale <= 10 ? "critica" : "bassa") : "ok";
  return {
    percentuale,
    inCarica,
    allarme,
    livello,
    etichetta: inCarica ? `In carica ${percentuale}%` : `Batteria ${percentuale}%`,
  };
}
