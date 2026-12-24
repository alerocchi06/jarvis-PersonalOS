// "Chat con i tuoi appunti": i PDF (o testi) delle lezioni si spezzano in pezzetti per pagina, si
// cercano per parole (BM25, con un po' di radici delle parole per l'italiano) e a Jarvis si passano
// SOLO i pezzi più pertinenti, con il nome del file e la pagina: così risponde dagli appunti e cita la
// fonte, invece di inventare. Qui la parte pura (nessuna rete, nessun browser): spezzare, cercare.
const STOP = new Set("il lo la i gli le un uno una di a da in con su per tra fra e ed o ma se che chi cui non è era sono come più anche del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle questo questa questi queste quello quella ho ha hanno mi ti ci vi si ne quale quali quando dove perché cosa cos qual può puoi posso essere fare fatto fa".split(" "));

export function tokenize(text) {
  return String(text || "")
    .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 6 ? t.slice(0, 6) : t));       // radice grezza: "derivata", "derivate", "derivazione" → "deriva"
}

// Pagine ({ pagina, testo }) → pezzi ({ pagina, testo }) di circa `max` caratteri, tagliati a fine frase.
export function spezza(pagine, max = 900) {
  const out = [];
  for (const p of pagine || []) {
    const testo = String(p.testo || "").replace(/\s+/g, " ").trim();
    if (testo.length < 25) continue;                       // pagina vuota o solo un numero
    const stampata = p.paginaStampata != null ? { paginaStampata: p.paginaStampata } : {};
    let resto = testo;
    while (resto.length > max) {
      let cut = resto.lastIndexOf(". ", max);
      if (cut < max * 0.5) cut = resto.lastIndexOf(" ", max);
      if (cut < 1) cut = max;
      out.push({ pagina: p.pagina, ...stampata, testo: resto.slice(0, cut + 1).trim() });
      resto = resto.slice(cut + 1).trim();
    }
    if (resto) out.push({ pagina: p.pagina, ...stampata, testo: resto });
  }
  return out;
}

// Ricerca BM25 sui pezzi. Restituisce i `k` migliori (con punteggio > 0), dal più al meno pertinente.
export function cerca(chunks, domanda, k = 6) {
  const q = [...new Set(tokenize(domanda))];
  if (!q.length || !chunks?.length) return [];
  const toks = chunks.map((c) => tokenize(c.testo));
  const N = chunks.length;
  const avg = toks.reduce((n, t) => n + t.length, 0) / N || 1;
  const df = Object.fromEntries(q.map((t) => [t, toks.reduce((n, arr) => n + (arr.includes(t) ? 1 : 0), 0)]));
  const K1 = 1.5, B = 0.75;
  const scored = chunks.map((c, i) => {
    const len = toks[i].length || 1;
    let s = 0;
    for (const t of q) {
      const tf = toks[i].reduce((n, x) => n + (x === t ? 1 : 0), 0);
      if (!tf) continue;
      const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
      s += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * len) / avg));
    }
    return { c, s };
  });
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map((x) => ({ ...x.c, punteggio: Math.round(x.s * 100) / 100 }));
}

// Pezzi → testo per il modello, con la fonte davanti a ognuno ("[Analisi.pdf p.12]" o "[Analisi.pdf p.PDF 5 (stampata 3)]").
export function conFonti(pezzi) {
  return pezzi.map((p) => {
    const pag = p.paginaStampata != null && p.paginaStampata !== p.pagina
      ? `p.PDF ${p.pagina} (stampata ${p.paginaStampata})`
      : `p.${p.pagina}`;
    return `[${p.doc} ${pag}] ${p.testo}`;
  }).join("\n\n");
}

// Un testo semplice (.txt, .md) senza pagine vere: lo si divide in "pagine" di circa 2500 caratteri.
export function paginaDaTesto(testo, per = 2500) {
  const t = String(testo || "");
  const out = [];
  for (let i = 0, n = 1; i < t.length; i += per, n++) out.push({ pagina: n, testo: t.slice(i, i + per) });
  return out;
}
