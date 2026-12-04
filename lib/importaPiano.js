// Importa il piano di studi da un testo incollato (dic 2026, richiesta dell'utente: "incollo il piano e diventa eventi sul calendario",
// e deve funzionare con QUALSIASI formato: tabella copiata dal Portale, testo di un PDF, elenco scritto a mano).
// L'AI legge il testo e risponde con un JSON (forma in ISTRUZIONI); qui c'è la parte PURA: controllare e ripulire quella risposta,
// e unirla ai dati che ci sono già. Niente rete, niente orologio (oggi arriva da fuori): provata in tests/importaPiano.test.mjs.
//
// Tre tipi di voce, ognuna dove l'app la usa già:
//  - lezioni (si ripetono ogni settimana) → profile.university.schedule, l'orario dell'Università;
//  - esami → profile.university.exams;
//  - eventi singoli (una revisione, un ricevimento, una scadenza) → la tabella appointments, cioè il calendario.
// Niente si salva senza passare dall'anteprima: l'utente vede tutto e toglie quello che è letto male.

export const GIORNI = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const GIORNO_DA_PAROLA = { lun: 0, mar: 1, mer: 2, gio: 3, ven: 4, sab: 5, dom: 6, mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
export const ORIGINE = "import";           // src delle lezioni importate (si sostituiscono a un nuovo import)
export const ORIGINE_EVENTI = "import-piano";   // source degli appuntamenti importati
export const MAX_TESTO = 20000;
const MAX_VOCI = 150;

export function istruzioni(oggi) {
  return `Leggi un piano di studi o un orario universitario incollato da un utente italiano e trasformalo in dati. Oggi è ${oggi} (AAAA-MM-GG): usalo per l'anno quando il testo dà solo giorno e mese (una data già passata da più di un mese è dell'anno prossimo).

Il testo può essere in qualsiasi forma: una tabella copiata (colonne separate da tab o spazi), il testo di un PDF, un elenco scritto a mano, un messaggio. Ignora intestazioni, numeri di pagina, codici che non servono.

Rispondi SOLO con un oggetto JSON in questa forma:
{
  "lezioni": [{ "materia": "nome del corso", "giorno": "lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica", "inizio": "HH:MM", "fine": "HH:MM", "aula": "aula o null", "dal": "AAAA-MM-GG o null", "al": "AAAA-MM-GG o null" }],
  "esami": [{ "materia": "nome del corso", "data": "AAAA-MM-GG", "ora": "HH:MM o null", "luogo": "aula/luogo o null" }],
  "eventi": [{ "titolo": "titolo breve", "data": "AAAA-MM-GG", "inizio": "HH:MM o null", "fine": "HH:MM o null", "luogo": "luogo o null" }],
  "dubbi": ["frase breve su ciò che non hai capito o hai dovuto indovinare"]
}

Regole:
- "lezioni" = cose che si ripetono OGNI SETTIMANA allo stesso giorno e ora (una riga per giorno: "lun e mer 10-12" sono due lezioni). "dal"/"al" solo se il testo dice quando iniziano e finiscono i corsi.
- "esami" = appelli, prove, scritti, orali, esoneri.
- "eventi" = tutto ciò che capita una volta sola con una data (revisione, ricevimento, scadenza, seminario).
- Orari in 24 ore. Se manca l'ora di fine di una lezione, NON inventarla: metti la lezione nei "dubbi".
- Non inventare niente che non sia scritto. Se il testo non contiene un piano di studi, rispondi con tre elenchi vuoti e un dubbio che lo spiega.`;
}

// ---------- controlli di base

const ORA = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
export function ora(v) {
  const m = ORA.exec(String(v ?? "").trim());
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

export function data(v) {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? s : null;
}

export function giorno(v) {
  if (Number.isInteger(v) && v >= 0 && v <= 6) return v;
  const s = String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return GIORNO_DA_PAROLA[s.slice(0, 3)] ?? null;
}

const testo = (v, max = 120) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s && s.toLowerCase() !== "null" ? s.slice(0, max) : null;
};

// impronta breve e stabile (stessa voce → stesso id: un nuovo import non la duplica)
export function impronta(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

const chiaveMateria = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// ---------- la risposta dell'AI → anteprima pulita

// Il primo oggetto JSON dentro una risposta (i modelli a volte ci mettono testo o ``` intorno).
export function estraiJson(raw) {
  const s = String(raw || "");
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a === -1 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

/**
 * Dalla risposta grezza dell'AI all'anteprima: { lezioni, esami, eventi, dubbi } con solo voci valide, oppure null se la risposta
 * non è nella forma giusta (allora si riprova con l'altra AI). Le voci scartate finiscono nei dubbi, così l'utente sa cosa manca.
 */
export function leggiRisposta(raw) {
  const j = typeof raw === "string" ? estraiJson(raw) : raw;
  if (!j || typeof j !== "object" || !["lezioni", "esami", "eventi"].some((k) => Array.isArray(j[k]))) return null;
  const dubbi = (Array.isArray(j.dubbi) ? j.dubbi : []).map((d) => testo(d, 200)).filter(Boolean).slice(0, 10);
  const scartate = [];

  const lezioni = [];
  for (const l of (j.lezioni || []).slice(0, MAX_VOCI)) {
    const v = { materia: testo(l?.materia), giorno: giorno(l?.giorno), inizio: ora(l?.inizio), fine: ora(l?.fine), aula: testo(l?.aula, 60), dal: data(l?.dal), al: data(l?.al) };
    if (!v.materia || v.giorno == null || !v.inizio || !v.fine || v.fine <= v.inizio) { scartate.push(v.materia || "una lezione"); continue; }
    lezioni.push(v);
  }
  const esami = [];
  for (const e of (j.esami || []).slice(0, MAX_VOCI)) {
    const v = { materia: testo(e?.materia), data: data(e?.data), ora: ora(e?.ora), luogo: testo(e?.luogo, 80) };
    if (!v.materia || !v.data) { scartate.push(v.materia ? `l'esame di ${v.materia}` : "un esame"); continue; }
    esami.push(v);
  }
  const eventi = [];
  for (const e of (j.eventi || []).slice(0, MAX_VOCI)) {
    const v = { titolo: testo(e?.titolo), data: data(e?.data), inizio: ora(e?.inizio), fine: ora(e?.fine), luogo: testo(e?.luogo, 80) };
    if (v.fine && (!v.inizio || v.fine <= v.inizio)) v.fine = null;
    if (!v.titolo || !v.data) { scartate.push(v.titolo || "un evento"); continue; }
    eventi.push(v);
  }
  if (scartate.length) dubbi.push(`Non ho potuto leggere bene: ${[...new Set(scartate)].slice(0, 5).join(", ")}${scartate.length > 5 ? "…" : ""}.`);
  return { lezioni: senzaDoppioni(lezioni, (l) => `${chiaveMateria(l.materia)}|${l.giorno}|${l.inizio}`), esami: senzaDoppioni(esami, (e) => `${chiaveMateria(e.materia)}|${e.data}`), eventi: senzaDoppioni(eventi, (e) => `${chiaveMateria(e.titolo)}|${e.data}|${e.inizio || ""}`), dubbi };
}

function senzaDoppioni(lista, chiave) {
  const visti = new Set();
  return lista.filter((x) => { const k = chiave(x); if (visti.has(k)) return false; visti.add(k); return true; });
}

// ---------- unire ai dati che ci sono già

/**
 * L'Università dopo l'import. Le lezioni importate la volta prima (src "import") si SOSTITUISCONO con le nuove: reincollare il piano
 * aggiornato non le raddoppia. Quelle scritte a mano o venute da Ateneo restano. Gli esami si aggiungono, saltando quelli che ci
 * sono già (stessa materia e data); la checklist di preparazione di un esame esistente non si tocca. Cambia SOLO schedule, exams e,
 * se l'orario importato dice quando finiscono i corsi, scheduleFrom/scheduleTo.
 */
export function unisciUniversita(university, { lezioni = [], esami = [] }) {
  const u = university || {};
  const out = { ...u };
  if (lezioni.length) {
    const nuove = lezioni.map((l) => {
      const id = `${ORIGINE}-${impronta(`${chiaveMateria(l.materia)}|${l.giorno}|${l.inizio}|${l.fine}`)}`;
      return { id, subject: l.materia, day: l.giorno, start: l.inizio, end: l.fine, ...(l.aula ? { room: l.aula } : {}), src: ORIGINE };
    });
    out.schedule = [...(u.schedule || []).filter((c) => c.src !== ORIGINE), ...nuove]
      .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    const dal = lezioni.map((l) => l.dal).filter(Boolean).sort();
    const al = lezioni.map((l) => l.al).filter(Boolean).sort();
    if (dal.length) out.scheduleFrom = dal[0];
    if (al.length) out.scheduleTo = al[al.length - 1];
  }
  if (esami.length) {
    const lista = u.exams || [];
    const ci = new Set(lista.map((e) => `${chiaveMateria(e.subject)}|${e.date}`));
    const nuovi = esami
      .filter((e) => !ci.has(`${chiaveMateria(e.materia)}|${e.data}`))
      .map((e) => ({ id: `${ORIGINE}-${impronta(`${chiaveMateria(e.materia)}|${e.data}`)}`, subject: e.materia, date: e.data, time: e.ora || null, location: e.luogo || null, topics: [] }));
    if (nuovi.length) out.exams = [...lista, ...nuovi].sort((a, b) => a.date.localeCompare(b.date));
  }
  return out;
}

// L'istante UTC di un'ora "da orologio di Roma" in un certo giorno (l'ora legale si sistema da sola).
export function isoDaRoma(giornoKey, hhmm) {
  const [y, m, d] = giornoKey.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const ipotesi = Date.UTC(y, m - 1, d, h, mi);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(ipotesi)).map((x) => [x.type, x.value]));
  const comeRoma = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute));
  return new Date(ipotesi - (comeRoma - ipotesi)).toISOString();
}

/**
 * Gli appuntamenti da scrivere per gli eventi: uno per evento che non c'è già (stesso titolo e stesso inizio). Senza ora è tutto il
 * giorno (00:00–24:00, come i compleanni); senza fine dura un'ora. `nuovoId` e `adesso` arrivano da fuori (niente orologio qui).
 */
export function appuntamentiDaEventi(eventi, esistenti = [], { nuovoId, adesso }) {
  const ci = new Set(esistenti.map((a) => `${chiaveMateria(a.title)}|${a.start}`));
  const out = [];
  for (const e of eventi) {
    const start = isoDaRoma(e.data, e.inizio || "00:00");
    const end = e.inizio
      ? (e.fine ? isoDaRoma(e.data, e.fine) : new Date(Date.parse(start) + 3600000).toISOString())
      : new Date(Date.parse(start) + 86400000).toISOString();
    const title = e.luogo ? `${e.titolo} · ${e.luogo}` : e.titolo;
    const k = `${chiaveMateria(title)}|${start}`;
    if (ci.has(k)) continue;
    ci.add(k);
    out.push({ id: nuovoId(), title, start, end, source: ORIGINE_EVENTI, createdAt: adesso });
  }
  return out;
}
