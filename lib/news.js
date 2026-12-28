// Le news (18 nov 2026): titoli, foto e sommari dai feed RSS pubblici dei giornali (Sky TG24, Il Sole 24 ORE, Corriere dello Sport, Motorsport.com, HDblog...),
// SENZA intelligenza artificiale: si mostrano com'erano. Funzioni pure, provate in tests/news.test.mjs; la rete sta in
// app/api/news/route.js.
// `filtro`: se c'è, tiene solo le voci il cui titolo o sommario lo contiene (per estrarre Inter o F1 da un feed generale).
const SOLE = "Il Sole 24 ORE";
const INTER = "\\binter\\b|interisti|biancocelest";
export const SEZIONI = [
  { id: "generali", etichetta: "Prima pagina", feed: [
    { url: "https://tg24.sky.it/rss/tg24.xml", fonte: "Sky TG24", max: 16 },
    { url: "https://www.ilsole24ore.com/rss/italia.xml", fonte: SOLE, max: 8 },
    { url: "https://www.ilsole24ore.com/rss/mondo.xml", fonte: SOLE, max: 8 },
  ] },
  { id: "interessi", etichetta: "I tuoi interessi", feed: [
    { url: "https://www.corrieredellosport.it/rss/calcio/serie-a", fonte: "Corriere dello Sport", tema: "Inter", filtro: INTER, max: 8 },
    { url: "https://it.motorsport.com/rss/f1/news/", fonte: "Motorsport.com", tema: "F1", max: 8 },
    { url: "https://www.ilsole24ore.com/rss/finanza.xml", fonte: SOLE, tema: "Mercati", max: 8 },
  ] },
  { id: "tech", etichetta: "Tecnologia e AI", feed: [{ url: "https://www.hdblog.it/rss/", fonte: "HDblog", max: 20 }] },
];

export function sezioniPerInteressi(interessi) {
  if (!interessi) return SEZIONI;
  const rubrica = SEZIONI.find(s => s.id === "interessi");
  const feed = [];
  if (interessi.calcio) {
    const { url, fonte, max } = rubrica.feed[0];
    feed.push({ url, fonte, max, tema: "Calcio" });
  }
  if (interessi.f1) feed.push(...rubrica.feed.filter(f => f.tema === "F1"));
  if (interessi.tennis) feed.push({ url: "https://www.ubitennis.com/feed/", fonte: "Ubitennis", tema: "Tennis", max: 8 });
  if (interessi.mercati) feed.push(...rubrica.feed.filter(f => f.tema === "Mercati"));
  return SEZIONI.map(s => s === rubrica ? { ...s, feed } : s).filter(s => s.feed.length);
}

const ENTITA = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodifica(s) {
  // Due passate: alcuni giornali codificano due volte (&amp;#039; → &#039; → ').
  const sciogli = (t) => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENTITA[e.toLowerCase()] ?? m;
  });
  return sciogli(sciogli(String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")))
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
const campo = (blocco, nome) => { const m = blocco.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, "i")); return m ? decodifica(m[1]) : ""; };
// il corpo di un campo com'è, con l'HTML dentro (per trovare la foto): CDATA tolto, entità del markup sciolte
const grezzo = (blocco, nome) => { const m = blocco.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, "i")); return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&") : ""; };
const httpsOk = (u) => { const x = String(u || "").trim().replace(/^http:\/\//i, "https://"); return /^https:\/\/\S+$/i.test(x) ? x : ""; };
const EST_IMG = /\.(jpe?g|png|webp|avif)(\?|$)/i;

// La foto di una voce: media:content / media:thumbnail, poi enclosure di tipo immagine, poi il primo <img> della descrizione.
export function immagineDi(blocco) {
  const media = blocco.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["']/i);
  if (media && httpsOk(media[1])) return httpsOk(media[1]);
  for (const e of blocco.matchAll(/<enclosure\b[^>]*>/gi)) {
    const url = e[0].match(/\burl=["']([^"']+)["']/i)?.[1];
    const tipo = e[0].match(/\btype=["']([^"']+)["']/i)?.[1] || "";
    if (url && (/^image\//i.test(tipo) || EST_IMG.test(url)) && httpsOk(url)) return httpsOk(url);
  }
  const img = (grezzo(blocco, "description") + grezzo(blocco, "content:encoded")).match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  return img ? httpsOk(img[1]) : "";
}

function sommarioDi(blocco, titolo) {
  const t = campo(blocco, "description");
  if (!t || t.toLowerCase() === titolo.toLowerCase()) return "";
  if (t.length <= 220) return t;
  const taglio = t.slice(0, 220);
  return `${taglio.slice(0, Math.max(taglio.lastIndexOf(" "), 120)).replace(/[,;:\s]+$/, "")}…`;
}

// RSS → [{ titolo, link, fonte, quando (ISO), sommario, immagine }], dal più recente; max `n`. Un titolo che finisce con " - Fonte"
// (Google News) perde la fonte. `fonteDefault`: la testata, se la voce non la dice.
export function leggiRss(xml, n = 10, fonteDefault = "") {
  const voci = [];
  for (const m of String(xml || "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const b = m[1];
    let titolo = campo(b, "title");
    const fonte = campo(b, "source") || fonteDefault;
    if (fonte && titolo.endsWith(` - ${fonte}`)) titolo = titolo.slice(0, -(fonte.length + 3)).trim();
    const link = campo(b, "link");
    if (!titolo || !/^https?:\/\//i.test(link)) continue;
    const t = new Date(campo(b, "pubDate"));
    voci.push({ titolo, link, fonte, quando: Number.isNaN(t.getTime()) ? null : t.toISOString(), sommario: sommarioDi(b, titolo), immagine: immagineDi(b) });
  }
  return voci.sort((a, b) => (b.quando || "").localeCompare(a.quando || "")).slice(0, n);
}

// Tiene solo le voci che contengono il filtro (testo di una regex, senza maiuscole) nel titolo o nel sommario.
export function filtra(voci, filtro) {
  if (!filtro) return voci;
  let re;
  try { re = new RegExp(filtro, "i"); } catch { return voci; }
  return voci.filter((v) => re.test(`${v.titolo} ${v.sommario}`));
}

// Unisce più elenchi senza doppioni (stesso titolo), dal più recente, alternando gli argomenti perché nessuno li copra tutti.
export function unisci(elenchi, n = 12) {
  const visti = new Set(), out = [];
  const code = elenchi.map((e) => [...e]);
  while (out.length < n && code.some((c) => c.length)) {
    for (const c of code) {
      const v = c.shift();
      if (!v) continue;
      const chiave = v.titolo.toLowerCase();
      if (visti.has(chiave)) continue;
      visti.add(chiave);
      out.push(v);
      if (out.length >= n) break;
    }
  }
  return out;
}

export function quantoFa(iso, ora = Date.now()) {
  const t = new Date(iso).getTime();
  if (!iso || Number.isNaN(t)) return "";
  const m = Math.max(0, Math.round((ora - t) / 60000));
  if (m < 60) return m <= 1 ? "adesso" : `${m} min fa`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h fa`;
  const g = Math.round(h / 24);
  return g === 1 ? "ieri" : `${g} giorni fa`;
}
