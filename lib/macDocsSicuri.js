// Logica pura del "Secondo Cervello" sul Mac: filtro privacy sui file, pulizia testo estratto,
// ricerca per pertinenza e formattazione dell'elenco documenti. Nessun accesso a disco o rete.
// Provata in tests/macDocsSicuri.test.mjs.
import { looksHealth } from "./finanza.js";
import { pulisciTestoEsterno } from "./scudoTesto.js";

export const ESTENSIONI_DOC = new Set([".pdf", ".txt", ".md", ".csv", ".docx", ".doc", ".rtf", ".odt", ".pptx", ".xlsx"]);

const NOME_SENSIBILE = /\b(carta (?:d )?identit[a]?|carta di credito|bancomat|passaport[oi]|patente|codice fiscale|tessera sanitaria|green pass|grean pass|bonific[oi]|iban|estratto conto|busta paga|stipendi[oi]|cud|730|isee|refert[oi]|analisi del sangue|analisi sangue|cartella clinica|ricetta medica|denuncia|password|credenzial[ei]|pin|seed phrase)\b/i;

const RE_IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const RE_CARTA = /\b(?:\d{4}[\s-]?){3}\d{4}\b/g;
const RE_CF = /\b[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z]\b/gi;

const STOP = new Set(["il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "di", "del", "della", "dei", "degli", "delle", "da", "dal", "dalla", "in", "nel", "nella", "su", "sul", "sulla", "per", "con", "tra", "fra", "che", "chi", "cui", "come", "dove", "quando", "quanto", "quanti", "quante", "mio", "mia", "miei", "mie", "tuo", "tua", "suo", "sua", "questo", "questa", "questi", "queste", "sono", "sei", "siamo", "essere", "avere", "fare", "fammi", "dimmi", "spiegami", "riassumimi", "creami", "trova", "trovami", "cerca", "cercami", "leggi", "leggimi", "controlla", "controllami", "guarda", "guardami", "file", "pdf", "documento", "documenti", "slide", "appunti", "mac", "jarvis", "flashcard", "carte", "ripasso", "domande", "esame", "esami", "sul", "nel", "dalle", "dagli", "alla", "alle", "allo", "anche", "tutto", "tutti", "tutte", "solo", "molto", "poco", "bene", "cosa", "cose", "puoi", "voglio", "vorrei", "serve", "servono"]);

export function normalizzaTesto(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function eNomeFileSensibile(percorso) {
  const norm = normalizzaTesto(percorso);
  return NOME_SENSIBILE.test(norm) || looksHealth(norm);
}

export function estensioneSupportata(nome) {
  const m = /(\.[a-z0-9]+)$/i.exec(String(nome || "").trim());
  return Boolean(m && ESTENSIONI_DOC.has(m[1].toLowerCase()));
}

const FILE_GUIDA = /^(leggimi|readme)\.(txt|md)$/i;
export function eFileGuida(nome) {
  return FILE_GUIDA.test(String(nome || "").trim());
}

export function suggerisciPromptDocumento(doc) {
  const nome = String(doc?.nome || "questo documento").trim();
  const cartella = normalizzaTesto(doc?.cartella || "");
  if (cartella.includes("contratt")) {
    return { bot: "Kiwi", prompt: `Controlla i punti chiave e le clausole importanti di ${nome}` };
  }
  if (/\.xlsx$/i.test(nome)) {
    return { bot: "Archimede", prompt: `Analizza la tabella ${nome}: riassumi colonne, totali e punti chiave` };
  }
  if (cartella.includes("universit") || cartella.includes("esam") || cartella.includes("poli")) {
    return { bot: "Archimede", prompt: `Riassumi ${nome} e crea 5 flashcard di ripasso` };
  }
  return { bot: "Archimede", prompt: `Riassumi i punti chiave di ${nome}` };
}

export function pulisciTestoDocumento(testo, maxChars = 12000) {
  const pulito = pulisciTestoEsterno(String(testo || ""))
    .replace(/\u0000/g, "")
    .replace(RE_IBAN, "[IBAN omesso]")
    .replace(RE_CARTA, "[carta omessa]")
    .replace(RE_CF, "[codice fiscale omesso]")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return pulito.length > maxChars ? `${pulito.slice(0, maxChars)}\n[…troncato per lunghezza…]` : pulito;
}

export function spezzaInParagrafi(testo, maxChars = 900, overlap = 120) {
  const s = String(testo || "").trim();
  if (!s) return [];
  if (s.length <= maxChars) return [s];
  const paragrafi = s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const blocchi = [];
  let cur = "";
  for (const p of paragrafi) {
    if (cur && cur.length + 2 + p.length > maxChars) {
      blocchi.push(cur);
      const coda = overlap > 0 ? cur.slice(-overlap).trim() : "";
      cur = coda ? `${coda}\n${p}` : p;
    } else {
      cur = cur ? `${cur}\n\n${p}` : p;
    }
    while (cur.length > maxChars) {
      blocchi.push(cur.slice(0, maxChars));
      cur = cur.slice(Math.max(1, maxChars - overlap));
    }
  }
  if (cur.trim()) blocchi.push(cur.trim());
  return blocchi;
}

/**
 * Ricerca full-text nei paragrafi dei documenti del Secondo Cervello (anche quando il nome del file è generico, es. Lezione_07.pdf).
 * Input: [{ nome, cartella, testo }], ritorna i migliori passaggi [{ nome, cartella, testo, score }].
 */
export function cercaPassaggiPertinenti(richiesta, blocchi = [], max = 4) {
  if (!Array.isArray(blocchi) || !blocchi.length) return [];
  const chiavi = [...new Set(paroleChiave(richiesta))];
  if (!chiavi.length) return [];
  const fraseNorm = normalizzaTesto(richiesta);
  const scored = [];
  for (const b of blocchi) {
    const norm = normalizzaTesto(b?.testo || "");
    if (!norm) continue;
    const tokens = new Set(norm.split(" "));
    let score = 0;
    let distinte = 0;
    for (const k of chiavi) {
      if (tokens.has(k)) {
        score += 5;
        distinte += 1;
      } else if (k.length >= 4 && norm.includes(k)) {
        score += 3;
        distinte += 1;
      }
    }
    if (distinte >= 2) score += distinte * 3;
    if (chiavi.length >= 2 && fraseNorm.length >= 8 && norm.includes(chiavi.slice(0, 2).join(" "))) score += 6;
    if (score >= 5) scored.push({ nome: b.nome, cartella: b.cartella, testo: b.testo, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max);
}

function paroleChiave(testo) {
  return normalizzaTesto(testo)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP.has(w));
}

/**
 * Ritorna i file più pertinenti alla richiesta (fino a `max`).
 * Se la richiesta nomina esplicitamente i documenti/file/slide/contratto/pdf ma nessuna parola chiave
 * matcha un nome preciso, restituisce solo se c'è almeno un match parziale (o l'unico file presente se ce n'è 1).
 */
export function cercaFilePertinenti(richiesta, docs = [], max = 2) {
  if (!Array.isArray(docs) || !docs.length) return [];
  const chiavi = paroleChiave(richiesta);
  if (!chiavi.length) return [];
  const segnati = [];
  for (const d of docs) {
    const etichetta = normalizzaTesto(`${d.cartella || ""} ${d.nome || ""}`);
    if (!etichetta) continue;
    const tokenDoc = etichetta.split(" ");
    let score = 0;
    for (const k of chiavi) {
      if (tokenDoc.includes(k)) score += 4;
      else if (k.length >= 3 && etichetta.includes(k)) score += 2;
      else if (k.length >= 4 && tokenDoc.some((td) => td.length >= 4 && k.includes(td))) score += 1;
    }
    if (score > 0) segnati.push({ doc: d, score });
  }
  segnati.sort((a, b) => b.score - a.score || (b.doc.mtime || 0) - (a.doc.mtime || 0));
  return segnati.slice(0, max).map((x) => x.doc);
}

export function formattaIndiceDocs(docs = [], { macAcceso = false } = {}) {
  if (!docs.length) {
    return [
      "📚 Secondo Cervello sul Mac",
      "",
      "Non ci sono ancora documenti nella cartella *Jarvis-Documenti* sul tuo Mac.",
      "Trascina lì dentro PDF, slide del Ateneo, appunti o contratti (nelle sottocartelle *Università*, *Contratti* o *Appunti*) e potrai farmeli leggere da qui!",
    ].join("\n");
  }
  const perCartella = new Map();
  for (const d of docs.slice(0, 40)) {
    const c = d.cartella || "Generale";
    if (!perCartella.has(c)) perCartella.set(c, []);
    perCartella.get(c).push(d.nome);
  }
  const righe = [
    `📚 Secondo Cervello sul Mac (${docs.length} ${docs.length === 1 ? "file" : "file"} · ${macAcceso ? "🟢 Mac pronto" : "💤 Mac spento"})`,
    "",
  ];
  for (const [cartella, nomi] of perCartella) {
    righe.push(`📁 *${cartella}*`);
    for (const n of nomi.slice(0, 10)) righe.push(`  • ${n}`);
    if (nomi.length > 10) righe.push(`  … e altri ${nomi.length - 10}`);
  }
  righe.push("", "Per usarli chiedi a un bot, es. «Archimede riassumimi le slide di Fisica e creami 5 flashcard» oppure «Kiwi controlla il contratto».");
  return righe.join("\n");
}
