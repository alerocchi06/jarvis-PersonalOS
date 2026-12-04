// Il riquadro delle notizie in Home (4 dic 2026, l'utente: "va fatto e fatto bene"). Sceglie dalle sezioni di /api/news (titoli dei
// feed pubblici, nessuna AI): in apertura la notizia più IMPORTANTE della prima pagina — quella di cui parlano più giornali,
// pesata per quanto è recente — poi un'altra dalla prima pagina e una per ciascun interesse (Inter, F1, Mercati) e la tecnologia,
// solo se fresche. Pura: `ora` arriva da fuori. Provata in tests/notizieHome.test.mjs. Chi la usa: components/CardNotizieHome.js.

const VUOTE = new Set("della delle degli dello dalla dalle dagli sulla sulle sugli nella nelle negli alla alle agli come dopo prima ancora anche contro senza sono stato stata essere hanno fatto oggi ieri tutti tutto cosa quando dove perché perche loro questo questa quello quella ecco nuovo nuova".split(" "));

// le parole che contano di un titolo (4+ lettere, senza le parole vuote)
export function paroleChiave(titolo) {
  return new Set(String(titolo || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !VUOTE.has(w)));
}

/** Quanto è importante una notizia: quante ALTRE fonti hanno un titolo con almeno 2 parole chiave in comune, pesato per l'età. */
export function punteggio(voce, tutte, ora) {
  const mie = paroleChiave(voce.titolo);
  const fonti = new Set();
  for (const altra of tutte) {
    if (altra === voce || altra.fonte === voce.fonte) continue;
    let comuni = 0;
    for (const w of paroleChiave(altra.titolo)) if (mie.has(w)) comuni++;
    if (comuni >= 2) fonti.add(altra.fonte);
  }
  const ore = voce.quando ? Math.max(0, (ora - Date.parse(voce.quando)) / 3600000) : 24;
  return (1 + fonti.size) / (1 + ore / 6);
}

/**
 * { apertura, altre }: l'apertura (con immagine se possibile) e fino a 4 altre, ognuna con `etichetta` (Prima pagina, Inter, F1...).
 * Niente doppioni (stesso titolo o stessa storia di quella in apertura), niente roba vecchia per gli interessi (più di 36 ore).
 */
export function scegliNotizie(sezioni = [], ora) {
  const sez = Object.fromEntries((sezioni || []).map((s) => [s.id, s.voci || []]));
  const prima = (sez.generali || []).filter((v) => v?.titolo && v.link);
  const ordinate = prima.map((v) => ({ v, p: punteggio(v, prima, ora) })).sort((a, b) => b.p - a.p).map((x) => x.v);
  const apertura = ordinate.find((v) => v.immagine) && ordinate.indexOf(ordinate.find((v) => v.immagine)) < 3 ? ordinate.find((v) => v.immagine) : ordinate[0] || null;
  const scelte = [];
  const usata = (v) => [apertura, ...scelte.map((s) => s.voce)].some((x) => x && (x.link === v.link || simile(x, v)));
  const seconda = ordinate.find((v) => v !== apertura && !usata(v));
  if (seconda) scelte.push({ voce: seconda, etichetta: "Prima pagina" });
  const fresca = (v) => v?.quando && ora - Date.parse(v.quando) < 36 * 3600000;
  for (const tema of ["Inter", "F1", "Mercati"]) {
    const v = (sez.interessi || []).find((x) => x.tema === tema && fresca(x) && !usata(x));
    if (v) scelte.push({ voce: v, etichetta: tema });
  }
  const tech = (sez.tech || []).find((x) => fresca(x) && !usata(x));
  if (tech) scelte.push({ voce: tech, etichetta: "Tecnologia" });
  return { apertura, altre: scelte.slice(0, 4) };
}

function simile(a, b) {
  const pa = paroleChiave(a.titolo);
  let comuni = 0;
  for (const w of paroleChiave(b.titolo)) if (pa.has(w)) comuni++;
  return comuni >= 3;
}
