// Le ripetizioni di un evento ricorrente dentro la finestra del calendario (5 dic 2026, dal brainstorming con Gemini). Prima il tetto di
// 500 contava ANCHE le ripetizioni passate: un evento giornaliero iniziato più di 500 giorni fa esauriva il tetto prima di arrivare a
// oggi e spariva dal calendario. Ora 500 vale solo per quelle dentro la finestra; quelle prima si saltano con un tetto di sicurezza
// molto più alto (una regola rotta non deve girare all'infinito). Pura: solo ical.js. Provata in tests/calendarioRicorrenze.test.mjs.
export const MAX_NELLA_FINESTRA = 500;
export const MAX_PRIMA = 50000;   // ~137 anni di eventi giornalieri

/** Chiama `ognuna(next)` per ogni ripetizione di `master` (ICAL.Event con le eccezioni già collegate) tra inizio e fine (ICAL.Time). */
export function perOgniRipetizione(master, inizio, fine, ognuna) {
  const it = master.iterator();
  let prima = 0, dentro = 0, next;
  while ((next = it.next())) {
    if (next.compare(fine) > 0) break;
    if (next.compare(inizio) < 0) { if (++prima > MAX_PRIMA) break; continue; }
    if (++dentro > MAX_NELLA_FINESTRA) break;
    ognuna(next);
  }
}
