// I sottoinsiemi delle destinazioni della cattura (l'elenco intero è
// DESTINATIONS in lib/classify.js). Stanno qui, senza import, perché li
// usano sia le rotte API sia CaptureBar nel browser — classify.js tira
// dentro il modello e lo store, che nel browser non possono andare.

// Quelle che "Annulla" sa cancellare senza toccare un saldo o una
// cronologia (vedi lib/captureUndo.js).
export const UNDOABLE_DESTINATIONS = ["task", "persone", "obiettivi", "finanze", "nutrizione", "calendario"];

// Quelle fra cui "Sposta" può cambiare destinazione: persone e obiettivi
// vivono nella stessa tabella dei task, finanze e nutrizione hanno una
// cancellazione già nota. Debiti, calendario e memoria restano fuori.
export const MOVABLE_DESTINATIONS = ["task", "persone", "finanze", "nutrizione", "obiettivi"];

// "AAAA-MM-GG" → giorno precedente "AAAA-MM-GG" (gestisce fine mese, capodanno e anni bisestili).
export function giornoPrecedente(oggi) {
  const m = String(oggi || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const anno = Number(m[1]);
  const mese = Number(m[2]);
  const giorno = Number(m[3]);
  const verifica = new Date(Date.UTC(anno, mese - 1, giorno));
  if (verifica.getUTCFullYear() !== anno || verifica.getUTCMonth() !== mese - 1 || verifica.getUTCDate() !== giorno) return null;
  return new Date(Date.UTC(anno, mese - 1, giorno - 1)).toISOString().slice(0, 10);
}

// Rimuove un pasto appena registrato cercandolo in `oggi` e, se scattata la mezzanotte, anche in `ieri`.
export function rimuoviPastoDaLog(dailyLogs, recordId, oggi) {
  if (!dailyLogs || typeof dailyLogs !== "object" || !recordId || !oggi) return dailyLogs;
  const giorni = [oggi, giornoPrecedente(oggi)].filter(Boolean);
  for (const data of giorni) {
    const log = dailyLogs[data];
    if (!log || !Array.isArray(log.meals)) continue;
    const filtrati = log.meals.filter((m) => m?.id !== recordId);
    if (filtrati.length !== log.meals.length) {
      return { ...dailyLogs, [data]: { ...log, meals: filtrati } };
    }
  }
  return dailyLogs;
}
