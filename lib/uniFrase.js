// La frase grande in cima alla schermata Università, scritta da codice (nessuna AI): il prossimo esame e cosa hai oggi
// a lezione. Pura: la data di oggi e l'ora arrivano da fuori.
const DAY_MS = 86400000;
export const giorniA = (data, oggi) => Math.round((Date.parse(`${data}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / DAY_MS);

export function quandoEsame(giorni) {
  if (giorni <= 0) return "oggi";
  if (giorni === 1) return "domani";
  return `tra ${giorni} giorni`;
}

// esami: [{subject, date}]; lezioniOggi: [{subject, start, end}] di oggi; ora: "HH:MM"; haOrario: l'orario è compilato.
export function fraseUni({ esami = [], oggi, lezioniOggi = [], ora = "00:00", haOrario = false } = {}) {
  const parti = [];
  const prossimi = esami.filter((e) => giorniA(e.date, oggi) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  if (prossimi.length) parti.push(`${prossimi[0].subject}: esame ${quandoEsame(giorniA(prossimi[0].date, oggi))}.`);
  if (haOrario) {
    const rimaste = lezioniOggi.filter((l) => l.end > ora).sort((a, b) => a.start.localeCompare(b.start));
    if (!lezioniOggi.length) parti.push("Oggi non hai lezioni.");
    else if (!rimaste.length) parti.push("Oggi le lezioni sono finite.");
    else {
      const l = rimaste[0];
      const inCorso = l.start <= ora;
      parti.push(inCorso ? `Adesso hai ${l.subject}.` : `Oggi la prossima lezione è ${l.subject} alle ${l.start}.`);
    }
  }
  return parti.join(" ") || "Nessun esame in programma.";
}

// La lezione che interessa ADESSO (per il riquadro Studio della Home, quando non c'è un piano di studio): quella in corso, la prossima di
// oggi, oppure "finite" / "nessuna". schedule: [{ subject, day (0=lun…6=dom), start, end, room? }]; giorno: indice di oggi (0=lun); ora "HH:MM".
// Pura. Restituisce { stato: "adesso" | "prossima" | "finite" | "nessuna", lezione? }. Senza orario compilato: null.
export function lezioneDelGiorno({ schedule = [], giorno, ora = "00:00" } = {}) {
  if (!Array.isArray(schedule) || schedule.length === 0) return null;
  const oggi = schedule.filter((c) => c && c.day === giorno && c.start && c.end).sort((a, b) => a.start.localeCompare(b.start));
  if (oggi.length === 0) return { stato: "nessuna" };
  const incorso = oggi.find((c) => c.start <= ora && c.end > ora);
  if (incorso) return { stato: "adesso", lezione: incorso };
  const prossima = oggi.find((c) => c.start > ora);
  if (prossima) return { stato: "prossima", lezione: prossima };
  return { stato: "finite" };
}

// L'orario vale solo dentro il periodo dei corsi (scheduleFrom/scheduleTo, se scritti): finiti i corsi, la Home e Università
// continuavano a dire "Analisi alle 8:30", mentre "La tua giornata" e il calendario no.
export function orarioInCorso(university, giornoKey) {
  const u = university || {};
  if (u.scheduleFrom && giornoKey < u.scheduleFrom) return [];
  if (u.scheduleTo && giornoKey > u.scheduleTo) return [];
  return u.schedule || [];
}

/**
 * Individua le "settimane di fuoco" (periodi di max 7 giorni con almeno 2 esami futuri).
 * Pura: nessuna rete, nessuna AI, "oggi" arriva da fuori.
 */
export function settimaneDiFuoco(esami = [], oggi, { orizzonteGiorni = 90 } = {}) {
  if (!Array.isArray(esami) || !oggi) return [];
  const prossimi = esami
    .filter((e) => e?.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
    .map((e) => ({ subject: String(e.subject || "Esame").trim(), date: e.date, g: giorniA(e.date, oggi) }))
    .filter((e) => Number.isFinite(e.g) && e.g >= 0 && e.g <= orizzonteGiorni)
    .sort((a, b) => a.date.localeCompare(b.date));

  const out = [];
  let i = 0;
  let guard = 0;
  while (i < prossimi.length && guard++ < 200) {
    const inizio = prossimi[i];
    const gruppo = [inizio];
    let j = i + 1;
    while (j < prossimi.length && prossimi[j].g - inizio.g <= 6) {
      gruppo.push(prossimi[j]);
      j++;
    }
    if (gruppo.length >= 2) {
      const fine = gruppo[gruppo.length - 1];
      const giorniArco = Math.max(1, fine.g - inizio.g + 1);
      const nomi = gruppo.map((e) => e.subject).join(", ");
      const arco = giorniArco === 1 ? "lo stesso giorno" : `in ${giorniArco} giorni`;
      out.push({
        dal: inizio.date,
        al: fine.date,
        giorniArco,
        traGiorni: inizio.g,
        esami: gruppo.map(({ subject, date }) => ({ subject, date })),
        etichetta: `${gruppo.length} esami ${arco}: ${nomi}`,
      });
      i = j;
    } else {
      i++;
    }
  }
  return out;
}
