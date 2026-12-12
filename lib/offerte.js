// "Avvisami quando esce un'offerta di…" (nov 2026): dalla frase scritta dall'utente ("monitor 27 pollici sotto 200 euro") ricava le parole
// da cercare e il prezzo massimo, e cerca negli ultimi post di un canale di offerte. Tutto puro e senza modello: solo confronti di testo.
const STOP = new Set(["di", "da", "a", "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "per", "con", "su", "in", "e", "che", "cerco", "aspetto", "voglio", "vorrei", "offerta", "offerte", "sconto", "sconti", "pollici", "pollice", "circa", "prezzo", "costa", "costi", "euro", "eur", "avvisami", "quando", "esce", "uscire", "trova", "trovami", "del", "della", "dei", "al", "alla", "ad", "o"]);

export const normalizza = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`´]/g, " ");

// Il punto davanti a una o due cifre finali è un decimale ("99.90"), davanti a tre è il separatore delle migliaia ("1.000").
const numero = (s) => {
  const n = Number(String(s).replace(/\.(?=\d{3}(?!\d))/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

// → { parole: ["monitor", "27"], maxPrezzo: 200 | null }
export function leggiRichiesta(testo) {
  let t = normalizza(testo);
  let maxPrezzo = null;
  const m = t.match(/(?:sotto|meno di|massimo|max|entro|fino a|al massimo|<)\s*(?:i\s*)?(\d+(?:[.,]\d+)?)\s*(?:€|euro|eur)?/);
  if (m) { maxPrezzo = numero(m[1]); t = t.replace(m[0], " "); }
  const parole = [];
  for (const p of t.split(/[^a-z0-9]+/)) {
    if (p.length < 2 || STOP.has(p) || parole.includes(p)) continue;
    parole.push(p);
  }
  return { parole: parole.slice(0, 6), maxPrezzo };
}

const RE_PREZZO = /(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*€/g;
const pulisciNome = (r) => r.replace(/^[\s\d)]*👉🏻?\s*/u, "").trim();

// I "prodotti" di un post: un'offerta singola, o un elenco ("1) 👉 … 💶 45,99€ invece di 114,97€ …") da separare riga per riga.
export function estraiVoci(post) {
  const righe = String(post?.testo || "").split("\n").map((r) => r.trim()).filter(Boolean);
  const blocchi = [];
  for (const r of righe) {
    if (/^[\s\d)]*👉/u.test(r)) blocchi.push([r]);
    else if (blocchi.length && !/^condiviso da/i.test(r)) blocchi[blocchi.length - 1].push(r);
  }
  const lista = blocchi.length ? blocchi : [righe.filter((r) => !/^condiviso da/i.test(r))];
  return lista.map((b) => {
    const testo = b.join("\n");
    const prezzi = [...testo.matchAll(RE_PREZZO)].map((x) => numero(x[1]));
    const nome = pulisciNome(blocchi.length ? b[0] : (righe[1] && /👉/u.test(righe[1]) ? righe[1] : righe[0] || ""));
    return { nome: nome || post?.titolo || "", prezzo: prezzi[0] ?? null, vecchio: prezzi[1] ?? null, testo: blocchi.length > 1 ? testo : `${post?.titolo || ""}\n${testo}` };
  });
}

// La parola c'è davvero? Deve cominciare a inizio parola ("monitor" trova "monitors", non "premonitore") e, se è un numero, non può
// essere un pezzo di un altro numero o di un prezzo ("27" non trova "127" né "27,99€"). Il testo si prova anche con numero e unità
// attaccati ("1 TB" vale come "1tb").
const sicura = (p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function contiene(testo, parola) {
  const fine = /\d$/.test(parola) ? "(?![0-9]|[.,][0-9]|\\s*(?:€|euro))" : "";
  const re = new RegExp(`(?:^|[^a-z0-9])${sicura(parola)}${fine}`);
  return re.test(testo) || re.test(testo.replace(/(\d)\s+([a-z])/g, "$1$2"));
}

// Il primo post (dal più recente) con un prodotto che ha TUTTE le parole e rispetta il prezzo massimo.
// dopoId: considera solo i post con id maggiore (quelli già visti si saltano).
export function cercaOfferta(posts, richiesta, { dopoId = 0 } = {}) {
  if (!richiesta?.parole?.length) return null;
  for (const post of posts || []) {
    if (Number(post.id) <= Number(dopoId)) continue;
    for (const v of estraiVoci(post)) {
      const t = normalizza(v.testo);
      if (!richiesta.parole.every((p) => contiene(t, p))) continue;
      if (richiesta.maxPrezzo != null && (v.prezzo == null || v.prezzo > richiesta.maxPrezzo)) continue;
      return { post, voce: v };
    }
  }
  return null;
}

// Come cercaOfferta, ma TUTTE le offerte che combaciano (dalla più recente): la ricerca resta aperta e le raccoglie man mano.
export function cercaOfferte(posts, richiesta, { dopoId = 0 } = {}) {
  const out = [];
  if (!richiesta?.parole?.length) return out;
  for (const post of posts || []) {
    if (Number(post.id) <= Number(dopoId)) continue;
    for (const v of estraiVoci(post)) {
      const t = normalizza(v.testo);
      if (!richiesta.parole.every((p) => contiene(t, p))) continue;
      if (richiesta.maxPrezzo != null && (v.prezzo == null || v.prezzo > richiesta.maxPrezzo)) continue;
      out.push({ post, voce: v });
    }
  }
  return out;
}

export const descriviOfferta = ({ voce }) => `${voce.nome}${voce.prezzo != null ? ` · ${voce.prezzo.toLocaleString("it-IT", { minimumFractionDigits: 2 })} €` : ""}${voce.vecchio != null ? ` (era ${voce.vecchio.toLocaleString("it-IT", { minimumFractionDigits: 2 })} €)` : ""}`;


// Le offerte da SFOGLIARE (non solo quelle aspettate): tutti i prodotti dei post, ognuno con foto, prezzo, prezzo vecchio e sconto %.
export function vociDelCanale(posts) {
  const out = [];
  for (const post of posts || []) {
    estraiVoci(post).forEach((v, i) => {
      if (!v.nome) return;
      const sconto = v.prezzo != null && v.vecchio != null && v.vecchio > v.prezzo ? Math.round((1 - v.prezzo / v.vecchio) * 100) : null;
      out.push({ chiave: `${post.id}-${i}`, nome: v.nome.replace(/\s+/g, " ").slice(0, 140), prezzo: v.prezzo, vecchio: v.vecchio, sconto, link: post.link, telegram: post.telegram, miniatura: post.miniatura || null, data: post.data || null, testo: v.testo });
    });
  }
  return out;
}

// Filtra per le parole scritte (tutte devono esserci).
export function filtraVoci(voci, query) {
  const parole = leggiRichiesta(query).parole;
  if (!parole.length) return voci;
  return voci.filter((v) => { const t = normalizza(`${v.nome}\n${v.testo}`); return parole.every((p) => contiene(t, p)); });
}
