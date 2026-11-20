// La ricerca approfondita (nov 2026, fase D: missioni autonome + pratiche assistite): invece di UNA ricerca sola (lib/research.js),
// Jarvis prepara un piano di 3–5 domande, le cerca sul web una alla volta (un passo per richiesta, mentre la pagina è aperta) e
// alla fine scrive un rapporto con dei CONTATTI PRONTI: un numero da chiamare, un sito da aprire, una mail da preparare.
// Limiti voluti: cerca, legge e riassume; NON invia, NON prenota e NON paga niente da solo — l'ultimo gesto lo fai tu.
// Qui sta la parte PURA (stato, ripulitura delle risposte del modello, azioni pronte). Lo stato vive in
// assignments.params.approfondita (kind "research"), senza nuove migrazioni.

export const MAX_PASSI = 5;
export const MIN_PASSI = 2;
export const MAX_ATTIVE = 3;       // al massimo tre ricerche in corso insieme (costano: ogni passo è una ricerca web)

const testo = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const TEL_RE = /^\+?[0-9][0-9 ./-]{5,18}[0-9]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// parsed: la risposta del modello al "fai un piano" → { passi: [{ id, domanda, stato: "da-fare" }] } o null.
export function sanificaPiano(parsed) {
  const grezzi = Array.isArray(parsed?.passi) ? parsed.passi : Array.isArray(parsed?.domande) ? parsed.domande : null;
  if (!grezzi) return null;
  const passi = grezzi.map((p) => testo(typeof p === "string" ? p : p?.domanda, 180)).filter((d) => d.length >= 6).slice(0, MAX_PASSI)
    .map((domanda, i) => ({ id: i + 1, domanda, stato: "da-fare", risultato: null }));
  return passi.length >= MIN_PASSI ? { passi } : null;
}

export const prossimoPasso = (ricerca) => (ricerca?.passi || []).find((p) => p.stato === "da-fare") || null;

export function avanzamento(ricerca) {
  const passi = ricerca?.passi || [];
  const fatti = passi.filter((p) => p.stato !== "da-fare").length;
  return { fatti, totale: passi.length, perc: passi.length ? Math.round((fatti / passi.length) * 100) : 0, finita: passi.length > 0 && fatti === passi.length };
}

// La risposta del modello a UN passo → { sintesi, opzioni[≤4], contatti: { telefono, sito, email } } (mai inventati: validati).
export function sanificaPasso(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  const sito = typeof parsed.sito === "string" && /^https:\/\/[^\s]+$/.test(parsed.sito.trim()) ? parsed.sito.trim().slice(0, 300) : null;
  const tel = testo(parsed.telefono, 24);
  const mail = testo(parsed.email, 80);
  const sintesi = testo(parsed.sintesi ?? parsed.summary, 600);
  const opzioni = Array.isArray(parsed.opzioni ?? parsed.options) ? (parsed.opzioni ?? parsed.options).map((o) => testo(String(o), 300)).filter(Boolean).slice(0, 4) : [];
  if (!sintesi && !opzioni.length) return null;
  return { sintesi, opzioni, contatti: { telefono: TEL_RE.test(tel) ? tel : null, sito, email: EMAIL_RE.test(mail) ? mail : null, luogo: testo(parsed.luogo, 60) || null } };
}

// Il rapporto finale (una sintesi dei passi): { sintesi, consigli[≤5] }.
export function sanificaRapporto(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  const sintesi = testo(parsed.sintesi ?? parsed.summary, 900);
  const consigli = Array.isArray(parsed.consigli) ? parsed.consigli.map((c) => testo(String(c), 260)).filter(Boolean).slice(0, 5) : [];
  return sintesi || consigli.length ? { sintesi, consigli } : null;
}

// Tutti i contatti trovati nei passi, senza doppioni (massimo 3 per tipo).
export function contattiTrovati(ricerca) {
  const out = { telefoni: [], siti: [], email: [] };
  for (const p of ricerca?.passi || []) {
    const c = p.risultato?.contatti;
    if (!c) continue;
    const aggiungi = (lista, valore) => { if (valore && !lista.some((x) => x.valore === valore)) lista.push({ valore, luogo: c.luogo || null }); };
    aggiungi(out.telefoni, c.telefono); aggiungi(out.siti, c.sito); aggiungi(out.email, c.email);
  }
  return { telefoni: out.telefoni.slice(0, 3), siti: out.siti.slice(0, 3), email: out.email.slice(0, 3) };
}

// Le azioni pronte da mostrare come pulsanti: chiamare (tel:), aprire un sito (https), scrivere una mail (mailto:).
// Sono soltanto collegamenti: parte tutto quando TOCCHI, mai da solo.
export function azioniPronte(ricerca) {
  const c = contattiTrovati(ricerca);
  return [
    ...c.telefoni.map((t) => ({ tipo: "chiama", etichetta: `Chiama ${t.valore}${t.luogo ? ` (${t.luogo})` : ""}`, href: `tel:${t.valore.replace(/[^\d+]/g, "")}` })),
    ...c.siti.map((s) => ({ tipo: "sito", etichetta: `Apri ${s.valore.replace(/^https:\/\/(www\.)?/, "").replace(/\/.*$/, "")}${s.luogo ? ` (${s.luogo})` : ""}`, href: s.valore })),
    ...c.email.map((e) => ({ tipo: "email", etichetta: `Scrivi a ${e.valore}${e.luogo ? ` (${e.luogo})` : ""}`, valore: e.valore })),
  ];
}

// Una ricerca nuova a partire dal piano.
export function nuovaRicerca(obiettivo, piano) {
  return { obiettivo: testo(obiettivo, 240), passi: piano.passi, rapporto: null, creata: new Date().toISOString() };
}

// Applica il risultato di un passo (o il suo fallimento) e restituisce la ricerca aggiornata.
export function conPasso(ricerca, id, risultato) {
  return { ...ricerca, passi: ricerca.passi.map((p) => (p.id === id ? { ...p, stato: risultato ? "fatto" : "non-riuscito", risultato: risultato || null } : p)) };
}

// Quale ricerca far avanzare nel giro in background (il "colpetto" ogni minuto del database): la più vecchia che non è occupata
// e non è ferma da troppo. Una ricerca ferma da più di due giorni (qualcosa è andato storto) non si tocca più da sola.
// ricerche: [{ id, createdAt, params: { approfondita: { inCorso } } }].
export const FERMA_DOPO_MS = 2 * 24 * 3600 * 1000;
export const OCCUPATA_MS = 90_000;
export function scegliDaAvanzare(ricerche, ora = Date.now()) {
  const daFare = (a) => {
    const r = a.params?.approfondita;
    if (!r) return false;
    const inizio = Date.parse(a.createdAt || "") || ora;
    if (ora - inizio >= FERMA_DOPO_MS) return false;                                   // ferma da troppo
    if (r.inCorso && ora - Date.parse(r.inCorso) < OCCUPATA_MS) return false;          // un passo è già in corso
    return prossimoPasso(r) !== null || !r.rapporto;                                  // restano passi, oppure manca il rapporto
  };
  return (ricerche || []).filter(daFare).sort((x, y) => String(x.createdAt || "").localeCompare(String(y.createdAt || "")))[0] || null;
}
