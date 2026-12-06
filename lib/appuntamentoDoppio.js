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
