// Il testo sotto la frase della Home (10 nov 2026): la striscia, ma in tono che non punisce. Una striscia lunga si mostra com'è; quando è
// corta (0–2 giorni) dopo un record alto, vederla scendere scoraggia, e allora si mostra la costanza della settimana ("5 giorni su 7"),
// che non si azzera con un giorno perso. Pura: i numeri arrivano da /api/streak. Restituisce { testo, record } o null se non c'è nulla.
export function testoStriscia({ striscia = 0, record = 0, settimana = null } = {}) {
  if (striscia >= 3) {
    return { testo: `Striscia di ${striscia} giorni`, record: record > striscia ? `record ${record}` : null };
  }
  if (Number.isFinite(settimana) && settimana >= 1) {
    return { testo: `${settimana} ${settimana === 1 ? "giorno" : "giorni"} su 7 questa settimana`, record: record > striscia && record >= 5 ? `record ${record}` : null };
  }
  if (striscia >= 1) return { testo: `Striscia di ${striscia} ${striscia === 1 ? "giorno" : "giorni"}`, record: record > striscia ? `record ${record}` : null };
  return null;
}
