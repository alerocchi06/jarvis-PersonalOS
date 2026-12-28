// Personalizzazione sicura "a caldo" di Jarvis (Gruppo 1):
// - Colore accento con contrasto AA garantito (scuro + chiaro)
// - Scala testo e densità compatta
// - Personalità testuale iniettata nel prompt dell'agente
// - Comandi rapidi (risposta immediata in 0 ms senza AI)
// - "Stilista" in italiano naturale che traduce richieste semplici in patch validate

export const INTERESSI_BASE = Object.freeze({ universita: true, calcio: true, f1: true, tennis: false, mercati: true });

export const PERSONALIZZA_STORAGE_KEY = "jarvis:personalizza";
export const PERSONALIZZA_NOTE_KIND = "personalizza";

export const ACCENTI = {
  vermiglio: { id: "vermiglio", nome: "Vermiglio", swatch: "#ff7a4d" },
  blu: { id: "blu", nome: "Blu", swatch: "#409cff" },
  verde: { id: "verde", nome: "Verde", swatch: "#30d158" },
  viola: { id: "viola", nome: "Viola", swatch: "#bf5af2" },
  oro: { id: "oro", nome: "Ambra", swatch: "#ffb340" },
  rosa: { id: "rosa", nome: "Rosa", swatch: "#ff6482" },
};

export const SCALE_TESTO = ["piccolo", "normale", "grande"];

export const PERSONALIZZA_DEFAULT = Object.freeze({
  accento: "vermiglio",
  testo: "normale",
  compatto: false,
  personalita: "",
  comandi: [],
});

const MAX_PERSONALITA = 240;
const MAX_COMANDI = 30;
const MAX_FRASE = 60;
const MAX_RISPOSTA = 400;

function pulisciRiga(s, maxLen) {
  return String(s || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function normalizzaChiaveComando(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[?!.,;:'"«»()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validaPersonalizza(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const accento = typeof src.accento === "string" && Object.hasOwn(ACCENTI, src.accento)
    ? src.accento
    : PERSONALIZZA_DEFAULT.accento;
  const testo = typeof src.testo === "string" && SCALE_TESTO.includes(src.testo)
    ? src.testo
    : PERSONALIZZA_DEFAULT.testo;
  const compatto = Boolean(src.compatto);
  const personalita = pulisciRiga(src.personalita, MAX_PERSONALITA);

  const rawComandi = Array.isArray(src.comandi) ? src.comandi : [];
  const visti = new Set();
  const comandi = [];
  for (const item of rawComandi) {
    if (!item || typeof item !== "object") continue;
    const frase = pulisciRiga(item.frase, MAX_FRASE);
    const risposta = pulisciRiga(item.risposta, MAX_RISPOSTA);
    const chiave = normalizzaChiaveComando(frase);
    if (!frase || !risposta || !chiave || visti.has(chiave)) continue;
    visti.add(chiave);
    const id = typeof item.id === "string" && item.id.trim()
      ? item.id.trim().slice(0, 48)
      : `cmd-${chiave.replace(/\s+/g, "-").slice(0, 32)}`;
    comandi.push({ id, frase, risposta });
    if (comandi.length >= MAX_COMANDI) break;
  }

  const config = { accento, testo, compatto, personalita, comandi };
  // Assente finché l’utente non ha scelto. Anche spegnere tutto è una scelta.
  if (src.interessi && typeof src.interessi === "object" && !Array.isArray(src.interessi)) {
    config.interessi = Object.fromEntries(Object.entries(INTERESSI_BASE).map(([id, base]) =>
      [id, typeof src.interessi[id] === "boolean" ? src.interessi[id] : base]));
  }
  return config;
}

export function unisciPersonalizza(corrente, patch) {
  const base = validaPersonalizza(corrente);
  if (!patch || typeof patch !== "object") return base;
  return validaPersonalizza({
    ...base,
    ...patch,
    comandi: "comandi" in patch ? patch.comandi : base.comandi,
  });
}

export function serializzaPersonalizza(cfg) {
  return JSON.stringify(validaPersonalizza(cfg));
}

export function parsePersonalizzaDaNote(note = []) {
  if (!Array.isArray(note) || note.length === 0) return { ...PERSONALIZZA_DEFAULT, comandi: [] };
  // Le note arrivano ordinate dalla più recente (o in ordine di inserimento): prendiamo l'ultima valida.
  for (const n of note) {
    const raw = typeof n === "string" ? n : n?.text;
    if (typeof raw !== "string" || !raw.trim().startsWith("{")) continue;
    try {
      const parsed = JSON.parse(raw);
      return validaPersonalizza(parsed);
    } catch {}
  }
  return { ...PERSONALIZZA_DEFAULT, comandi: [] };
}

// Cerca un comando rapido configurato dall'utente (0 ms, zero AI).
export function abbinaComandoRapido(testoUtente, comandi = []) {
  if (!Array.isArray(comandi) || comandi.length === 0) return null;
  const chiave = normalizzaChiaveComando(testoUtente);
  if (!chiave) return null;
  for (const c of comandi) {
    const target = normalizzaChiaveComando(c?.frase);
    if (!target) continue;
    if (chiave === target || chiave === `jarvis ${target}` || chiave === `ehi jarvis ${target}`) {
      return { comando: c, risposta: c.risposta };
    }
  }
  return null;
}

// Stilista "a caldo": traduce una frase italiana semplice in una patch grafica/stile 100% sicura.
export function interpretaRichiestaStile(richiesta) {
  const testo = String(richiesta || "").trim();
  if (!testo) return { ok: false, errore: "Scrivi cosa vuoi cambiare (es. «colore blu e testo più grande»)." };
  const low = normalizzaChiaveComando(testo);

  // Ripristino completo
  if (/\b(ripristina|reset|resetta|originale|predefinito|default|come prima|torna normale)\b/.test(low) && !/\b(testo|caratter\w*|font)\b/.test(low)) {
    return {
      ok: true,
      reset: true,
      patch: { accento: "vermiglio", testo: "normale", compatto: false },
      tema: "auto",
      riepilogo: "Aspetto ripristinato ai valori originali.",
    };
  }

  const patch = {};
  let tema = null;
  const modifiche = [];

  // Colori accento
  if (/\b(blu|azzurr\w*|celeste|oceano)\b/.test(low)) {
    patch.accento = "blu";
    modifiche.push("colore Blu");
  } else if (/\b(verde|smeraldo|foresta|menta)\b/.test(low)) {
    patch.accento = "verde";
    modifiche.push("colore Verde");
  } else if (/\b(viola|indaco|lilla|porpora)\b/.test(low)) {
    patch.accento = "viola";
    modifiche.push("colore Viola");
  } else if (/\b(oro|dorato|ambra|giallo)\b/.test(low)) {
    patch.accento = "oro";
    modifiche.push("colore Ambra");
  } else if (/\b(rosa|fucsia|magenta)\b/.test(low)) {
    patch.accento = "rosa";
    modifiche.push("colore Rosa");
  } else if (/\b(vermiglio|arancione|rosso|corallo)\b/.test(low)) {
    patch.accento = "vermiglio";
    modifiche.push("colore Vermiglio");
  }

  // Tema chiaro / scuro / automatico
  if (/\b(tema chiaro|modalita chiara|sfondo chiaro|bianco)\b/.test(low)) {
    tema = "light";
    modifiche.push("tema chiaro");
  } else if (/\b(tema scuro|modalita scura|sfondo scuro|nero|notte)\b/.test(low)) {
    tema = "dark";
    modifiche.push("tema scuro");
  } else if (/\b(tema automatico|automatico)\b/.test(low)) {
    tema = "auto";
    modifiche.push("tema automatico");
  }

  // Scala testo
  if (/\b(piu grande|piu grandi|ingrandisci|testo grande|caratteri grandi|leggibile)\b/.test(low)) {
    patch.testo = "grande";
    modifiche.push("testo più grande");
  } else if (/\b(piu piccolo|piu piccoli|rimpicciolisci|testo piccolo|caratteri piccoli)\b/.test(low)) {
    patch.testo = "piccolo";
    modifiche.push("testo più piccolo");
  } else if (/\b(testo normale|caratteri normali|dimensione normale)\b/.test(low)) {
    patch.testo = "normale";
    modifiche.push("testo normale");
  }

  // Compatto
  if (/\b(compatt\w*|piu strett\w*|meno spazio)\b/.test(low)) {
    patch.compatto = true;
    modifiche.push("modalità compatta");
  } else if (/\b(arios\w*|piu spazio|non compatt\w*|normale spazio)\b/.test(low)) {
    patch.compatto = false;
    modifiche.push("spaziatura normale");
  }

  // Personalità esplicita
  const mPers = testo.match(/(?:personalit[aà]|tono|stile)\s*[:\-]\s*(.+)$/i)
    || testo.match(/^(?:parla|rispondi|sii)\s+(?:in modo\s+)?(.+)$/i);
  if (mPers && mPers[1]?.trim()) {
    patch.personalita = pulisciRiga(mPers[1], MAX_PERSONALITA);
    modifiche.push("personalità aggiornata");
  }

  if (modifiche.length === 0) {
    return {
      ok: false,
      errore: "Non ho riconosciuto una modifica grafica o di tono. Prova per esempio: «colore verde e testo più grande», «tema scuro», «rispondi in modo più diretto» oppure «ripristina».",
    };
  }

  return {
    ok: true,
    patch,
    ...(tema ? { tema } : {}),
    riepilogo: `Applicato: ${modifiche.join(", ")}.`,
  };
}

// Applica gli attributi sicuri al documento nel browser (nessun CSS arbitrario).
export function applicaPersonalizzaAlDocumento(cfg, doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.documentElement) return;
  const clean = validaPersonalizza(cfg);
  const el = doc.documentElement;
  if (clean.accento && clean.accento !== "vermiglio") el.dataset.accento = clean.accento;
  else delete el.dataset.accento;
  if (clean.testo && clean.testo !== "normale") el.dataset.testo = clean.testo;
  else delete el.dataset.testo;
  if (clean.compatto) el.dataset.compatto = "1";
  else delete el.dataset.compatto;
}

const TEMI_VALIDI = new Set(["light", "dark", "auto"]);

// Valida in modo rigido il JSON restituito dallo Stilista AI su richieste libere:
// accetta SOLO i campi sicuri (accento, testo, compatto, tema, personalita), mai CSS arbitrario.
export function estraiPatchDaJsonAi(raw) {
  const testo = String(raw || "").trim();
  const match = testo.match(/\{[\s\S]*\}/);
  if (!match) return { ok: false, errore: "risposta non leggibile" };
  let obj;
  try {
    obj = JSON.parse(match[0]);
  } catch {
    return { ok: false, errore: "json non valido" };
  }
  if (!obj || typeof obj !== "object") return { ok: false, errore: "oggetto non valido" };

  const patch = {};
  if (typeof obj.accento === "string" && Object.hasOwn(ACCENTI, obj.accento)) {
    patch.accento = obj.accento;
  }
  if (typeof obj.testo === "string" && SCALE_TESTO.includes(obj.testo)) {
    patch.testo = obj.testo;
  }
  if (typeof obj.compatto === "boolean") {
    patch.compatto = obj.compatto;
  }
  if (typeof obj.personalita === "string" && obj.personalita.trim()) {
    patch.personalita = pulisciRiga(obj.personalita, MAX_PERSONALITA);
  }
  const tema = typeof obj.tema === "string" && TEMI_VALIDI.has(obj.tema) ? obj.tema : null;
  if (Object.keys(patch).length === 0 && !tema) {
    return { ok: false, errore: "nessuna modifica sicura riconosciuta" };
  }
  const riepilogo = typeof obj.riepilogo === "string" && obj.riepilogo.trim()
    ? pulisciRiga(obj.riepilogo, 160)
    : "Stile aggiornato.";
  return { ok: true, patch, ...(tema ? { tema } : {}), riepilogo };
}
