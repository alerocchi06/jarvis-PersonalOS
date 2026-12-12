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
