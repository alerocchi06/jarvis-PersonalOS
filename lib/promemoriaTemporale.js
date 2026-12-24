// Promemoria a orario e relativi a eventi in calendario (dic 2026).
// Modulo puro: zero rete, zero DB.
// Gestisce sia:
//  1) Promemoria relativi a un evento futuro in calendario:
//     "ricordami 1 ora prima della prossima lezione della patente di pagare le lezioni"
//     "ricordami di portare la tessera 30 minuti prima del dentista"
//  2) Promemoria a orario esplicito o relativo ad adesso:
//     "ricordami tra 45 minuti di spegnere il forno"
//     "ricordami domani alle 10 di chiamare Marco"
import { getDateKey, formatLocal } from "./date.js";
import { isoDaRoma } from "./importaPiano.js";

const STOP_EVENTO = new Set([
  "il", "lo", "la", "i", "gli", "le", "l", "un", "uno", "una", "di", "del", "dello", "della",
  "dei", "degli", "delle", "a", "al", "allo", "alla", "da", "dal", "in", "nel", "per", "con",
  "prossimo", "prossima", "prossimi", "prossime", "mio", "mia", "andare", "fare", "avere", "essere",
]);

const SINONIMI = {
  patente: ["guida", "autoscuola", "pista", "moto", "scuola guida"],
  guida: ["patente", "autoscuola", "pista"],
  autoscuola: ["patente", "guida"],
  dentista: ["visita", "odontoiatra", "dottore"],
  esame: ["appello", "prova"],
  appello: ["esame"],
  volo: ["aereo", "partenza", "aeroporto"],
  treno: ["stazione", "frecciarossa", "italo"],
  palestra: ["allenamento", "workout"],
};

const norm = (s) => String(s || "")
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[«»"'`’.,!?;:()[\]]+/g, " ")
  .replace(/\s+/g, " ")
  .trim();

function parseQuantitaMinuti(rawNum, unita) {
  const u = norm(unita);
  const s = norm(rawNum);
  let n = Number(s.replace(",", "."));
  if (!Number.isFinite(n)) {
    const map = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, dieci: 10, quindici: 15, venti: 20, trenta: 30, quarantacinque: 45 };
    n = map[s] ?? NaN;
  }
  if (!Number.isFinite(n) || n <= 0) return null;
  if (u.startsWith("min")) return Math.round(n);
  if (u.startsWith("or")) return Math.round(n * 60);
  if (u.startsWith("giorn")) return Math.round(n * 1440);
  return null;
}

function pulisciCosa(s) {
  return String(s || "")
    .trim()
    .replace(/^[,;:\s]+/, "")
    .replace(/^(?:di\s+|che\s+devo\s+|che\s+)/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
}

/**
 * Estrae un promemoria relativo a un evento in calendario, es.:
 * - "ricordami 1 ora prima della prossima lezione della patente, di andare a pagare le lezioni"
 * - "ricordami di portare la tessera 30 minuti prima del dentista"
 * - "avvisami il giorno prima dell'esame di Fisica di stampare i fogli"
 */
export function estraiPromemoriaRelativo(testo) {
  const t = String(testo || "").trim();
  if (!/^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria\b)/i.test(t)) return null;

  // Caso A: "ricordami [anticipo] prima/dopo di/della [evento], di/che [cosa]"
  const reA = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+(?:(mezz['’]?ora)|(?:il\s+)?(giorno)|(\d+|un['’]?|uno|una|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|quarantacinque)\s*(minuti|minuto|min|ore|ora|giorni|giorno))\s+(prima|dopo)\s+(?:di\s+|del(?:la|lo|l['’])?\s*|dei\s+|degli\s+|delle\s+|il\s+|lo\s+|la\s+|l['’]\s*)?(.+?)(?:,\s*(?:di\s+|che\s+)|\s+(?:di\s+(?=(?:andare|pagare|portare|chiamare|comprare|prendere|mandare|inviare|fare|stampare|controllare|preparare|ritirare|passare|scrivere|disdire|prenotare|consegnare|studiare|chiedere)\b)|che\s+))(.+)$/i;
  const mA = reA.exec(t);
  if (mA) {
    const minuti = mA[1] ? 30 : mA[2] ? 1440 : parseQuantitaMinuti(mA[3], mA[4]);
    const direzione = norm(mA[5]) === "dopo" ? "dopo" : "prima";
    const riferimento = String(mA[6] || "").trim().replace(/^[,.\s]+|[,.\s]+$/g, "");
    const cosa = pulisciCosa(mA[7]);
    if (minuti && riferimento.length >= 2 && cosa.length >= 2) {
      return {
        tipo: "relativo",
        direzione,
        anticipoMinuti: minuti,
        offsetMinuti: direzione === "dopo" ? minuti : -minuti,
        riferimento,
        cosa,
      };
    }
  }

  // Caso B: "ricordami di [cosa] [anticipo] prima/dopo di/della [evento]"
  const reB = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+(?:di\s+|che\s+)?(.+?)\s+(?:(mezz['’]?ora)|(?:il\s+)?(giorno)|(\d+|un['’]?|uno|una|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|quarantacinque)\s*(minuti|minuto|min|ore|ora|giorni|giorno))\s+(prima|dopo)\s+(?:di\s+|del(?:la|lo|l['’])?\s*|dei\s+|degli\s+|delle\s+|il\s+|lo\s+|la\s+|l['’]\s*)?(.+)$/i;
  const mB = reB.exec(t);
  if (mB) {
    const cosa = pulisciCosa(mB[1]);
    const minuti = mB[2] ? 30 : mB[3] ? 1440 : parseQuantitaMinuti(mB[4], mB[5]);
    const direzione = norm(mB[6]) === "dopo" ? "dopo" : "prima";
    const riferimento = String(mB[7] || "").trim().replace(/[.!?]+$/, "");
    if (minuti && riferimento.length >= 2 && cosa.length >= 2) {
      return {
        tipo: "relativo",
        direzione,
        anticipoMinuti: minuti,
        offsetMinuti: direzione === "dopo" ? minuti : -minuti,
        riferimento,
        cosa,
      };
    }
  }

  return null;
}

/**
 * Estrae un promemoria a orario esplicito o relativo ad adesso:
 * - "ricordami tra 45 minuti di spegnere il forno"
 * - "ricordami domani alle 10 di chiamare Marco"
 */
export function estraiPromemoriaAssoluto(testo, adessoMs = Date.now()) {
  const t = String(testo || "").trim();
  if (!/^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria\b)/i.test(t)) return null;

  // "ricordami tra X minuti/ore di Y"
  const reTra = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+tra\s+(?:(mezz['’]?ora)|(\d+|un['’]?|uno|una|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|quarantacinque)\s*(minuti|minuto|min|ore|ora))\s+(?:di\s+|che\s+)?(.+)$/i;
  const mTra = reTra.exec(t);
  if (mTra) {
    const minuti = mTra[1] ? 30 : parseQuantitaMinuti(mTra[2], mTra[3]);
    const cosa = pulisciCosa(mTra[4]);
    if (minuti && cosa.length >= 2) {
      const startMs = adessoMs + minuti * 60_000;
      return { tipo: "assoluto", startIso: new Date(startMs).toISOString(), cosa };
    }
  }

  // "ricordami oggi/domani/dopodomani/stasera alle HH[:MM] di Y"
  const reGiornoOra = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+(oggi|domani|dopodomani|stasera)\s+alle\s+(\d{1,2})(?::(\d{2}))?\s+(?:di\s+|che\s+)?(.+)$/i;
  const mGO = reGiornoOra.exec(t);
  if (mGO) {
    const parolaGiorno = norm(mGO[1]);
    const hh = Number(mGO[2]);
    const mm = mGO[3] != null ? Number(mGO[3]) : 0;
    const cosa = pulisciCosa(mGO[4]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && cosa.length >= 2) {
      const offsetGiorni = parolaGiorno === "domani" ? 1 : parolaGiorno === "dopodomani" ? 2 : 0;
      const baseKey = getDateKey(new Date(adessoMs));
      const targetKey = new Date(Date.parse(`${baseKey}T12:00:00Z`) + offsetGiorni * 86400000).toISOString().slice(0, 10);
      const orario = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      const startIso = isoDaRoma(targetKey, orario);
      return { tipo: "assoluto", startIso, cosa };
    }
  }

  // "ricordami alle HH[:MM] di Y" (oggi se futuro, altrimenti domani)
  const reSoloOra = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+alle\s+(\d{1,2})(?::(\d{2}))?\s+(?:di\s+|che\s+)?(.+)$/i;
  const mSO = reSoloOra.exec(t);
  if (mSO) {
    const hh = Number(mSO[1]);
    const mm = mSO[2] != null ? Number(mSO[2]) : 0;
    const cosa = pulisciCosa(mSO[3]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && cosa.length >= 2) {
      const baseKey = getDateKey(new Date(adessoMs));
      const orario = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      let startIso = isoDaRoma(baseKey, orario);
      if (Date.parse(startIso) <= adessoMs) {
        const nextKey = new Date(Date.parse(`${baseKey}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
        startIso = isoDaRoma(nextKey, orario);
      }
      return { tipo: "assoluto", startIso, cosa };
    }
  }

  // "ricordami di Y tra X minuti/ore" (ordine inverso)
  const reInvTra = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+(?:di\s+|che\s+)?(.+?)\s+tra\s+(?:(mezz['’]?ora)|(\d+|un['’]?|uno|una|due|tre|quattro|cinque|sei|dieci|quindici|venti|trenta|quarantacinque)\s*(minuti|minuto|min|ore|ora))[.!?]*$/i;
  const mIT = reInvTra.exec(t);
  if (mIT) {
    const cosa = pulisciCosa(mIT[1]);
    const minuti = mIT[2] ? 30 : parseQuantitaMinuti(mIT[3], mIT[4]);
    if (minuti && cosa.length >= 2) {
      return { tipo: "assoluto", startIso: new Date(adessoMs + minuti * 60_000).toISOString(), cosa };
    }
  }

  // "ricordami di Y oggi/domani/dopodomani/stasera alle HH[:MM]" o "ricordami di Y alle HH[:MM]"
  const reInvOra = /^(?:ricorda(?:mi|rmi)|avvisa(?:mi|rmi)|promemoria)\s+(?:di\s+|che\s+)?(.+?)\s+(?:(oggi|domani|dopodomani|stasera)\s+)?alle\s+(\d{1,2})(?::(\d{2}))?[.!?]*$/i;
  const mIO = reInvOra.exec(t);
  if (mIO) {
    const cosa = pulisciCosa(mIO[1]);
    const parolaGiorno = mIO[2] ? norm(mIO[2]) : "";
    const hh = Number(mIO[3]);
    const mm = mIO[4] != null ? Number(mIO[4]) : 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && cosa.length >= 2) {
      const baseKey = getDateKey(new Date(adessoMs));
      const orario = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      if (parolaGiorno) {
        const offsetGiorni = parolaGiorno === "domani" ? 1 : parolaGiorno === "dopodomani" ? 2 : 0;
        const targetKey = new Date(Date.parse(`${baseKey}T12:00:00Z`) + offsetGiorni * 86400000).toISOString().slice(0, 10);
        return { tipo: "assoluto", startIso: isoDaRoma(targetKey, orario), cosa };
      }
      let startIso = isoDaRoma(baseKey, orario);
      if (Date.parse(startIso) <= adessoMs) {
        const nextKey = new Date(Date.parse(`${baseKey}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
        startIso = isoDaRoma(nextKey, orario);
      }
      return { tipo: "assoluto", startIso, cosa };
    }
  }

  return null;
}

function paroleChiave(testo) {
  return norm(testo)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP_EVENTO.has(w));
}

/**
 * Trova il prossimo evento futuro del calendario che corrisponde al riferimento
 * (usando anche sinonimi comuni come patente ↔ guida/autoscuola).
 */
export function trovaProssimoEventoPerPromemoria(eventi, riferimento, adessoMs = Date.now()) {
  const parole = paroleChiave(riferimento);
  if (!parole.length) return null;

  const candidati = [];
  for (const ev of eventi || []) {
    const startMs = Date.parse(ev?.start);
    if (!Number.isFinite(startMs) || startMs <= adessoMs) continue;
    if (ePromemoria(ev)) continue;
    const testoEv = norm(`${ev.title || ""} ${ev.location || ""} ${ev.description || ""}`);
    if (!testoEv) continue;

    let punteggio = 0;
    for (const w of parole) {
      if (testoEv.includes(w)) {
        punteggio += 2;
      } else {
        const sin = SINONIMI[w] || [];
        if (sin.some((s) => testoEv.includes(s))) punteggio += 1.5;
      }
    }
    if (punteggio >= 1.5) {
      candidati.push({ ev, startMs, punteggio });
    }
  }

  if (!candidati.length) return null;
  // Vince il punteggio più alto; a parità, l'evento più vicino nel futuro
  candidati.sort((a, b) => (b.punteggio - a.punteggio) || (a.startMs - b.startMs));
  return candidati[0].ev;
}

function formattaOffset(offsetMinuti) {
  const dir = offsetMinuti >= 0 ? "dopo" : "prima";
  const minuti = Math.abs(offsetMinuti);
  if (minuti >= 1440 && minuti % 1440 === 0) {
    const g = minuti / 1440;
    return g === 1 ? `1 giorno ${dir}` : `${g} giorni ${dir}`;
  }
  if (minuti >= 60 && minuti % 60 === 0) {
    const h = minuti / 60;
    return h === 1 ? `1 ora ${dir}` : `${h} ore ${dir}`;
  }
  return `${minuti} minuti ${dir}`;
}

export function ePromemoria(a) {
  return String(a?.source || "") === "promemoria" || String(a?.source || "").startsWith("promemoria:");
}

export function codificaSourcePromemoria(parentId, offsetMinuti) {
  if (!parentId || !Number.isFinite(offsetMinuti)) return "promemoria";
  return `promemoria:${String(parentId).trim()}:${Math.round(offsetMinuti)}`;
}

export function decodificaSourcePromemoria(source) {
  const m = /^promemoria:([^:]+):(-?\d+)$/.exec(String(source || ""));
  if (!m) return null;
  return { parentId: m[1], offsetMinuti: Number(m[2]) };
}

/**
 * Quando un evento padre viene spostato o cancellato, calcola in modo puro
 * quali promemoria dipendenti vanno spostati o rimossi automaticamente.
 */
export function calcolaAggiornamentiDipendenti(appuntamenti = [], { parentId, azione, nuovoStartIso = null } = {}) {
  if (!parentId) return { daSpostare: [], daCancellare: [] };
  const dipendenti = (appuntamenti || []).filter((a) => decodificaSourcePromemoria(a?.source)?.parentId === parentId);
  if (azione === "cancella") {
    return { daSpostare: [], daCancellare: dipendenti.map((a) => a.id) };
  }
  if (azione === "sposta" && nuovoStartIso) {
    const baseMs = Date.parse(nuovoStartIso);
    if (!Number.isFinite(baseMs)) return { daSpostare: [], daCancellare: [] };
    const daSpostare = dipendenti.map((a) => {
      const dep = decodificaSourcePromemoria(a.source);
      const nextStartMs = baseMs + dep.offsetMinuti * 60_000;
      return {
        id: a.id,
        start: new Date(nextStartMs).toISOString(),
        end: new Date(nextStartMs + 15 * 60_000).toISOString(),
      };
    });
    return { daSpostare, daCancellare: [] };
  }
  return { daSpostare: [], daCancellare: [] };
}

/**
 * Risolve una richiesta di promemoria in un oggetto pronto per il salvataggio in `appointments`.
 */
export function calcolaPromemoria(testo, { eventi = [], adessoMs = Date.now() } = {}) {
  const rel = estraiPromemoriaRelativo(testo);
  if (rel) {
    const ev = trovaProssimoEventoPerPromemoria(eventi, rel.riferimento, adessoMs);
    if (!ev) {
      return {
        riconosciuto: true,
        ok: false,
        motivo: "evento_non_trovato",
        riferimento: rel.riferimento,
        cosa: rel.cosa,
        messaggio: `⏰ Non trovo nessun evento futuro simile a «${rel.riferimento}» nel tuo calendario. Scrivimi giorno e ora esatti (es. «ricordami venerdì alle 14 di ${rel.cosa}») oppure segna prima l'evento in calendario!`,
      };
    }
    const evStartMs = Date.parse(ev.start);
    const avvisoMs = evStartMs + rel.offsetMinuti * 60_000;
    const offsetTesto = formattaOffset(rel.offsetMinuti);
    if (avvisoMs <= adessoMs) {
      return {
        riconosciuto: true,
        ok: false,
        motivo: "orario_passato",
        eventoCollegato: ev.title,
        messaggio: `⏰ Ho trovato «${ev.title}» (${formatLocal(ev.start)}), ma ${offsetTesto} è già passato. Vuoi che te lo ricordi tra poco (es. «ricordami tra 15 minuti di ${rel.cosa}»)?`,
      };
    }
    const startIso = new Date(avvisoMs).toISOString();
    const endIso = new Date(avvisoMs + 15 * 60_000).toISOString();
    return {
      riconosciuto: true,
      ok: true,
      tipo: "relativo",
      titolo: `⏰ Promemoria: ${rel.cosa}`,
      cosa: rel.cosa,
      startIso,
      endIso,
      eventoCollegato: ev.title,
      eventoCollegatoId: ev.id || null,
      eventoStartIso: ev.start,
      anticipoMinuti: rel.anticipoMinuti,
      offsetMinuti: rel.offsetMinuti,
      anticipoTesto: offsetTesto,
      source: codificaSourcePromemoria(ev.id || null, rel.offsetMinuti),
      conferma: `⏰ *Promemoria impostato*\n• *Cosa:* ${rel.cosa}\n• *Quando ti avviso:* ${formatLocal(startIso)} (${offsetTesto} di «${ev.title}»)\nSe sposti o cancelli l'evento in Jarvis, il promemoria si aggiorna da solo!`,
    };
  }

  const ass = estraiPromemoriaAssoluto(testo, adessoMs);
  if (ass) {
    const avvisoMs = Date.parse(ass.startIso);
    if (avvisoMs <= adessoMs - 60_000) {
      return {
        riconosciuto: true,
        ok: false,
        motivo: "orario_passato",
        messaggio: `⏰ Quell'orario (${formatLocal(ass.startIso)}) è già passato: indicami un orario futuro.`,
      };
    }
    const endIso = new Date(avvisoMs + 15 * 60_000).toISOString();
    return {
      riconosciuto: true,
      ok: true,
      tipo: "assoluto",
      titolo: `⏰ Promemoria: ${ass.cosa}`,
      cosa: ass.cosa,
      startIso: ass.startIso,
      endIso,
      conferma: `⏰ *Promemoria impostato*\n• *Cosa:* ${ass.cosa}\n• *Quando ti avviso:* ${formatLocal(ass.startIso)}\nTi manderò una notifica e un messaggio qui su WhatsApp a quell'ora.`,
    };
  }

  return { riconosciuto: false };
}

/**
 * Seleziona i promemoria (`source === "promemoria"`) scaduti nella finestra recente
 * (ultimi 90 min fino a +2 min) e non ancora notificati.
 */
export function promemoriaDaInviare(appuntamenti = [], rifGiaInviati = new Set(), adessoMs = Date.now()) {
  const daMs = adessoMs - 90 * 60_000;
  const aMs = adessoMs + 2 * 60_000;
  const gia = rifGiaInviati instanceof Set ? rifGiaInviati : new Set(rifGiaInviati || []);
  return (appuntamenti || []).filter((a) => {
    if (!ePromemoria(a) || !a?.id) return false;
    const ms = Date.parse(a.start);
    if (!Number.isFinite(ms) || ms < daMs || ms > aMs) return false;
    return !gia.has(`promemoria:${a.id}`);
  });
}
