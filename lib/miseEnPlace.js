// Mise en place (5 dic 2026, brainstorming con Gemini e Groq: "come in cucina, si prepara tutto prima del servizio"). Per ogni impegno
// di domani, le cose da preparare o portare, ricavate dal tipo di impegno: una lezione chiede il materiale della materia, un esame il
// documento, la palestra la borsa, una partita il biglietto. Si guarda la sera in "Chiudi la giornata" (components/CardChiudiGiornata.js),
// quando vuoi tu: niente avvisi. Pura: niente rete, niente modello. Provata in tests/miseEnPlace.test.mjs.

// Regole: la prima che corrisponde al titolo (o al luogo) decide il tipo. Le cose sono brevi, da spuntare.
const REGOLE = [
  { tipo: "esame", re: /\b(esame|esami|appello|orale|scritto|prova in itinere|compitino)\b/i, cose: ["documento d'identità", "badge / tessera universitaria", "penne e calcolatrice"] },
  { tipo: "lezione", re: /\b(lezione|lezioni|laboratorio|lab|esercitazione|ricevimento|seminario)\b/i, cose: ["quaderno e penne", "portatile carico"] },
  { tipo: "palestra", re: /\b(palestra|allenamento|gym|calcetto|padel|piscina|nuoto|corsa|tennis)\b/i, cose: ["borsa della palestra", "borraccia", "cambio e asciugamano"] },
  { tipo: "volo", re: /\b(volo|aereo|aeroporto|ryanair|easyjet|ita airways)\b/i, cose: ["documento d'identità", "carta d'imbarco", "caricatore"] },
  { tipo: "treno", re: /\b(treno|frecciarossa|italo|trenitalia|stazione)\b/i, cose: ["biglietto", "documento d'identità", "caricatore"] },
  { tipo: "evento", re: /\b(partita|concerto|teatro|cinema|spettacolo|mostra|museo|stadio)\b/i, cose: ["biglietto", "documento d'identità"] },
  { tipo: "medico", re: /\b(dentista|medico|visita|analisi del sangue|ospedale|fisioterap|oculista|dermatolog)\b/i, cose: ["tessera sanitaria", "impegnativa o referti precedenti"] },
  { tipo: "colloquio", re: /\b(colloquio|tirocinio|stage|intervista)\b/i, cose: ["CV stampato", "documento d'identità"] },
];

/** La materia da una lezione o un esame: "Lezione di Analisi 1 · aula 5" → "Analisi 1". */
function materiaDi(titolo) {
  const m = String(titolo || "").match(/\b(?:lezione|esame|esercitazione|laboratorio|ricevimento|orale|scritto|appello)\s+(?:di\s+)?([^·,\-–(]+)/i);
  return m ? m[1].trim().replace(/\s+/g, " ") : null;
}

/**
 * eventi: [{ title, start, allDay?, location?, documentsCount? }] di domani.
 * → [{ chiave, titolo, ora, cose: [{ id, testo }] }] solo per gli impegni che chiedono qualcosa, nell'ordine della giornata.
 * Ogni cosa ha un id stabile (impegno + testo) per ricordare la spunta.
 */
export function cosaPortare(eventi = []) {
  const out = [];
  for (const e of [...eventi].filter((x) => x?.title).sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")))) {
    const testo = `${e.title} ${e.location || ""}`;
    const regola = REGOLE.find((r) => r.re.test(testo));
    if (!regola) continue;
    const cose = [...regola.cose];
    if (regola.tipo === "lezione" || regola.tipo === "esame") {
      const materia = materiaDi(e.title);
      if (materia) cose.unshift(`materiale di ${materia}`);
    }
    // il biglietto già allegato all'evento: lo si dice, così non lo cerchi in giro
    if (e.documentsCount > 0) {
      const i = cose.findIndex((c) => /biglietto|carta d'imbarco/.test(c));
      if (i >= 0) cose[i] = `${cose[i]} (è allegato all'impegno)`;
    }
    const chiave = `${String(e.start || "").slice(0, 16)}|${e.title}`;
    out.push({ chiave, tipo: regola.tipo, titolo: e.title, ora: e.allDay ? null : e.start, cose: cose.map((t) => ({ id: `${chiave}|${t}`, testo: t })) });
  }
  return out;
}
