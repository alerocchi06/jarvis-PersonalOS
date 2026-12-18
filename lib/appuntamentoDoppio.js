// Gli appuntamenti doppi (6 dic 2026: "Volo Roma–Turin" comparso 8 volte nello stesso minuto, probabilmente un invito letto da foto e confermato
// più volte): chi crea un appuntamento controlla prima se ce n'è già uno con lo stesso titolo (senza badare a maiuscole e spazi) e la stessa
// ora di inizio. Pura, provata (tests/appuntamentoDoppio.test.mjs).
const norma = (t) => String(t || "").trim().replace(/\s+/g, " ").toLowerCase();

export function trovaDoppio(appuntamenti, titolo, startIso) {
  const t = norma(titolo);
  const s = new Date(startIso).getTime();
  if (!t || Number.isNaN(s)) return null;
  return (appuntamenti || []).find((a) => norma(a?.title) === t && new Date(a?.start).getTime() === s) || null;
}

// Una seconda lettura della stessa foto può cambiare la formulazione del titolo.
// Accetta solo una corrispondenza univoca, allo stesso istante e con la stessa attività.
export function trovaDaFoto(appuntamenti, testo, start) {
  const chiave = (s) => {
    const t = norma(s);
    const codice = t.match(/\b(tessera|prenotazione|biglietto)\s*(?:n[.°º]?\s*)?[:#-]?\s*(\d{2,})\b/);
    if (!codice) return null;
    const parole = new Set(t.match(/[\p{L}]{4,}/gu) || []);
    for (const p of ["della","delle","dello","dalla","presso","alle","entro","numero","tessera","prenotazione","biglietto","lezione","lezioni","lunedì","martedì","mercoledì","giovedì","venerdì","sabato","domenica"]) parole.delete(p);
    return { codice: codice[1] + codice[2], parole };
  };
  const k = chiave(testo);
  if (!k) return null;
  const candidati = (appuntamenti || []).filter(a => {
    if (Date.parse(a.start) !== Date.parse(start)) return false;
    const altra = chiave(a.title);
    return altra?.codice === k.codice && [...k.parole].filter(p => altra.parole.has(p)).length >= 2;
  });
  return candidati.length === 1 ? candidati[0] : null;
}
