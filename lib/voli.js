// Logica pura per i voli: riconoscimento compagnia e numero volo, calcolo apertura check-in
// (distinguendo posto scelto vs senza posto scelto), individuazione info mancanti (terminal,
// regola check-in), decisione ricerca Mac (Ivy) vs paracadute cloud, formattazione avvisi e
// gestione pulita dentro profile.trips senza nuove migrazioni database.
// Nessuna rete, nessun database, nessun orologio interno ("adesso" arriva sempre da fuori).
import { formatLocal, getDateKey, getTimezone, istanteLocale } from "./date.js";

const ORA_MS = 3600 * 1000;
export const SOGLIA_PARACADUTE_PARTENZA_ORE = 24;
export const SOGLIA_PARACADUTE_CHECKIN_ORE = 2;
export const ATTESA_MAC_MINUTI = 15;
export const COOLDOWN_RICERCA_CLOUD_ORE = 6;

// Aeroporti USA principali: alcune compagnie (ITA, Air France, KLM, TAP) aprono il check-in
// a 24 ore invece di 30–48 ore sui voli diretti verso/dagli Stati Uniti.
const AEROPORTI_USA = new Set([
  "JFK", "EWR", "LGA", "LAX", "MIA", "ORD", "SFO", "BOS", "IAD", "DCA",
  "ATL", "DFW", "SEA", "LAS", "MCO", "PHL", "CLT", "DEN", "IAH", "MSP",
]);

const CITTA_PER_IATA = {
  TRN: "Milano", FCO: "Roma Fiumicino", CIA: "Roma Ciampino", MXP: "Milano Malpensa",
  LIN: "Milano Linate", BGY: "Milano Bergamo", NAP: "Napoli", CTA: "Catania",
  PMO: "Palermo", VCE: "Venezia", TSF: "Treviso", BLQ: "Bologna", FLR: "Firenze",
  PSA: "Pisa", BRI: "Bari", BDS: "Brindisi", CAG: "Cagliari", OLB: "Olbia",
  AHO: "Alghero", VRN: "Verona", GOA: "Genova", SUF: "Lamezia Terme",
  LHR: "Londra", LGW: "Londra", STN: "Londra", LTN: "Londra",
  CDG: "Parigi", ORY: "Parigi", BVA: "Parigi", BCN: "Barcellona", MAD: "Madrid",
  AMS: "Amsterdam", FRA: "Francoforte", MUC: "Monaco", BER: "Berlino",
  LIS: "Lisbona", OPO: "Porto", ATH: "Atene", VIE: "Vienna", ZRH: "Zurigo",
  GVA: "Ginevra", BRU: "Bruxelles", CRL: "Bruxelles Charleroi", DUB: "Dublino",
  PRG: "Praga", BUD: "Budapest", WAW: "Varsavia", KRK: "Cracovia",
  OTP: "Bucarest", SOF: "Sofia", TIA: "Tirana", IST: "Istanbul", SAW: "Istanbul",
  DXB: "Dubai", DOH: "Doha", JFK: "New York", EWR: "New York",
};

export const COMPAGNIE_VOLI = [
  {
    id: "wizzair",
    nome: "Wizz Air",
    alias: ["wizz air", "wizzair", "wizz"],
    prefissi: ["W4", "W6", "W9", "5W"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 30 * 24,
    checkinUrl: "https://wizzair.com/it-it/informazioni-e-servizi/informazioni-di-prenotazione/check-in-e-imbarco",
  },
  {
    id: "ryanair",
    nome: "Ryanair",
    alias: ["ryanair", "malta air", "buzz", "lauda"],
    prefissi: ["FR", "RK", "RR", "LW"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 60 * 24,
    checkinUrl: "https://www.ryanair.com/it/it/check-in",
  },
  {
    id: "easyjet",
    nome: "easyJet",
    alias: ["easyjet", "easy jet"],
    prefissi: ["U2", "EC", "DS", "EJU", "EZY"],
    checkinOreSenzaPosto: 30 * 24,
    checkinOreConPosto: 30 * 24,
    checkinUrl: "https://www.easyjet.com/it/aiuto/imbarco-e-volo/check-in-online",
  },
  {
    id: "ita",
    nome: "ITA Airways",
    alias: ["ita airways", "ita-airways", "alitalia"],
    prefissi: ["AZ"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinOreUsa: 24,
    checkinUrl: "https://www.ita-airways.com/it_it/check-in.html",
  },
  {
    id: "vueling",
    nome: "Vueling",
    alias: ["vueling"],
    prefissi: ["VY"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 30 * 24,
    checkinUrl: "https://www.vueling.com/it/servizi-vueling/check-in-online",
  },
  {
    id: "volotea",
    nome: "Volotea",
    alias: ["volotea"],
    prefissi: ["V7"],
    checkinOreSenzaPosto: 4 * 24,
    checkinOreConPosto: 30 * 24,
    checkinUrl: "https://www.volotea.com/it/check-in/",
  },
  {
    id: "lufthansa",
    nome: "Lufthansa",
    alias: ["lufthansa"],
    prefissi: ["LH"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinUrl: "https://www.lufthansa.com/it/it/online-check-in",
  },
  {
    id: "airdolomiti",
    nome: "Air Dolomiti",
    alias: ["air dolomiti", "airdolomiti"],
    prefissi: ["EN"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinUrl: "https://www.airdolomiti.it/check-in",
  },
  {
    id: "swiss",
    nome: "SWISS",
    alias: ["swiss air", "swiss international", "swiss"],
    prefissi: ["LX"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinUrl: "https://www.swiss.com/it/it/fly/check-in/online-check-in",
  },
  {
    id: "austrian",
    nome: "Austrian Airlines",
    alias: ["austrian airlines", "austrian"],
    prefissi: ["OS"],
    checkinOreSenzaPosto: 47,
    checkinOreConPosto: 47,
    checkinUrl: "https://www.austrian.com/it/it/online-check-in",
  },
  {
    id: "eurowings",
    nome: "Eurowings",
    alias: ["eurowings"],
    prefissi: ["EW"],
    checkinOreSenzaPosto: 72,
    checkinOreConPosto: 72,
    checkinUrl: "https://www.eurowings.com/it/le-tue-informazioni/check-in.html",
  },
  {
    id: "airfrance",
    nome: "Air France",
    alias: ["air france", "airfrance"],
    prefissi: ["AF"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinOreUsa: 24,
    checkinUrl: "https://wwws.airfrance.it/check-in",
  },
  {
    id: "klm",
    nome: "KLM",
    alias: ["klm"],
    prefissi: ["KL"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinOreUsa: 24,
    checkinUrl: "https://www.klm.it/check-in",
  },
  {
    id: "ba",
    nome: "British Airways",
    alias: ["british airways"],
    prefissi: ["BA"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 24,
    checkinUrl: "https://www.britishairways.com/travel/olcilandingpageauthreq/public/it_it",
  },
  {
    id: "iberia",
    nome: "Iberia",
    alias: ["iberia"],
    prefissi: ["IB"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 24,
    checkinUrl: "https://www.iberia.com/it/autocheckin-online/",
  },
  {
    id: "aireuropa",
    nome: "Air Europa",
    alias: ["air europa", "aireuropa"],
    prefissi: ["UX"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinOreUsa: 24,
    checkinUrl: "https://www.aireuropa.com/it/it/aea/check-in.html",
  },
  {
    id: "transavia",
    nome: "Transavia",
    alias: ["transavia"],
    prefissi: ["HV", "TO"],
    checkinOreSenzaPosto: 30,
    checkinOreConPosto: 30,
    checkinUrl: "https://www.transavia.com/it-IT/la-mia-transavia/check-in/",
  },
  {
    id: "tap",
    nome: "TAP Air Portugal",
    alias: ["tap air portugal", "tap portugal"],
    prefissi: ["TP"],
    checkinOreSenzaPosto: 36,
    checkinOreConPosto: 36,
    checkinOreUsa: 24,
    checkinUrl: "https://www.flytap.com/it-it/check-in",
  },
  {
    id: "aerlingus",
    nome: "Aer Lingus",
    alias: ["aer lingus", "aerlingus"],
    prefissi: ["EI"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinOreUsa: 24,
    checkinUrl: "https://www.aerlingus.com/html/check-in-it.html",
  },
  {
    id: "brussels",
    nome: "Brussels Airlines",
    alias: ["brussels airlines"],
    prefissi: ["SN"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 24,
    checkinUrl: "https://www.brusselsairlines.com/it/it/fly/check-in",
  },
  {
    id: "neos",
    nome: "Neos",
    alias: ["neos air", "neos"],
    prefissi: ["NO"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinUrl: "https://www.neosair.it/it/prima_del_volo/web_check_in",
  },
  {
    id: "turkish",
    nome: "Turkish Airlines",
    alias: ["turkish airlines", "turkish"],
    prefissi: ["TK"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 24,
    checkinUrl: "https://www.turkishairlines.com/it-int/flights/manage-booking/",
  },
  {
    id: "emirates",
    nome: "Emirates",
    alias: ["emirates"],
    prefissi: ["EK"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinUrl: "https://www.emirates.com/it/italian/manage-booking/online-check-in/",
  },
  {
    id: "qatar",
    nome: "Qatar Airways",
    alias: ["qatar airways", "qatar"],
    prefissi: ["QR"],
    checkinOreSenzaPosto: 48,
    checkinOreConPosto: 48,
    checkinOreUsa: 24,
    checkinUrl: "https://www.qatarairways.com/it-it/services-checking-in.html",
  },
  {
    id: "norwegian",
    nome: "Norwegian",
    alias: ["norwegian"],
    prefissi: ["DY", "D8"],
    checkinOreSenzaPosto: 24,
    checkinOreConPosto: 24,
    checkinUrl: "https://www.norwegian.com/it/informazioni-di-viaggio/check-in-e-imbarco/",
  },
  {
    id: "pegasus",
    nome: "Pegasus Airlines",
    alias: ["pegasus airlines", "pegasus"],
    prefissi: ["PC"],
    checkinOreSenzaPosto: 72,
    checkinOreConPosto: 72,
    checkinUrl: "https://www.flypgs.com/it/check-in",
  },
];

const COMPAGNIA_PER_PREFISSO = new Map();
for (const c of COMPAGNIE_VOLI) {
  for (const p of c.prefissi) COMPAGNIA_PER_PREFISSO.set(p.toUpperCase(), c);
}

const PREFISSI_VIETATI = new Set([
  "T1", "T2", "T3", "T4", "T5", "IL", "LA", "LE", "LO", "DA", "DI", "IN",
  "AL", "SU", "AM", "PM", "EU", "IT", "US", "UK", "OK", "NO", "OR", "AT",
]);

const pulisciTesto = (v, max = 120) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!s || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") return null;
  if (s.length <= max) return s;
  const tagliato = s.slice(0, max - 1);
  const ultimoSpazio = tagliato.lastIndexOf(" ");
  return `${(ultimoSpazio > max * 0.6 ? tagliato.slice(0, ultimoSpazio) : tagliato).replace(/[,;:\s-]+$/, "")}…`;
};

export function normalizzaIata(v) {
  const s = String(v ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(s) ? s : null;
}

export function normalizzaTerminal(v) {
  const raw = pulisciTesto(v, 40);
  if (!raw) return null;
  if (/^(non\s+specificat|sconosciut|n\/a|nessun|da\s+definir|tbd|unknown|\?)/i.test(raw)) return null;
  const m = raw.match(/^(?:terminal\s*|t\s*)([A-Z0-9]{1,3})$/i);
  if (m) return `Terminal ${m[1].toUpperCase()}`;
  return raw;
}

export function normalizzaNumeroVolo(v) {
  const raw = pulisciTesto(v, 20);
  if (!raw) return null;
  const m = raw.toUpperCase().match(/^([A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])[\s-]?(\d{1,4}[A-Z]?)$/);
  if (!m) return null;
  const prefisso = m[1];
  const numero = m[2];
  if (PREFISSI_VIETATI.has(prefisso) && !COMPAGNIA_PER_PREFISSO.has(prefisso)) return null;
  return `${prefisso} ${numero}`;
}

/**
 * Estrae il primo codice volo riconoscibile da un testo libero (es. "Volo W4 6123 Milano Catania").
 * Evita falsi positivi come "T1", "IL 12", "DA 20".
 */
export function estraiNumeroVolo(testo) {
  const s = String(testo || "");
  if (!s) return null;
  // 1) Prefissi noti di compagnie aeree (anche senza parola "volo" davanti)
  for (const m of s.matchAll(/\b([A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])[\s-]?(\d{2,4}[A-Z]?)\b/g)) {
    const prefisso = m[1].toUpperCase();
    // "NO" (Neos) e "TO" (Transavia) sono anche parole comuni: richiedono la compagnia o "volo"/"flight"
    if ((prefisso === "NO" || prefisso === "TO") && !/\b(neos|transavia|volo|flight)\b/i.test(s)) continue;
    if (COMPAGNIA_PER_PREFISSO.has(prefisso)) return `${prefisso} ${m[2].toUpperCase()}`;
  }
  // 2) Qualunque codice IATA esplicitamente preceduto da "volo" / "flight" / "n."
  const esplicito = s.match(/\b(?:volo|flight|n\.|nr\.?)\s+([A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])[\s-]?(\d{2,4}[A-Z]?)\b/i);
  if (esplicito) {
    const pref = esplicito[1].toUpperCase();
    if (!PREFISSI_VIETATI.has(pref)) return `${pref} ${esplicito[2].toUpperCase()}`;
  }
  return null;
}

/**
 * Riconosce la compagnia da nome esplicito, prefisso del numero volo o testo libero.
 */
export function riconosciCompagnia({ compagnia = null, numeroVolo = null, testo = null } = {}) {
  const nomeLow = String(compagnia || "").toLowerCase().trim();
  if (nomeLow) {
    for (const c of COMPAGNIE_VOLI) {
      if (c.alias.some((a) => nomeLow.includes(a))) return c;
    }
  }
  const numNorm = normalizzaNumeroVolo(numeroVolo) || estraiNumeroVolo(testo);
  if (numNorm) {
    const pref = numNorm.split(" ")[0];
    if (COMPAGNIA_PER_PREFISSO.has(pref)) return COMPAGNIA_PER_PREFISSO.get(pref);
  }
  const testoLow = String(testo || "").toLowerCase();
  if (testoLow) {
    for (const c of COMPAGNIE_VOLI) {
      for (const a of c.alias) {
        // Evita falsi positivi di parole corte come "neos" dentro altre parole
        const re = new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (re.test(testoLow)) return c;
      }
    }
  }
  return null;
}

function normalizzaOra(v) {
  const m = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(String(v ?? "").trim());
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

export function isoPartenza(data, ora) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ""))) return null;
  const [y, m, d] = data.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  const oraNorm = normalizzaOra(ora);
  const [h, mi] = oraNorm ? oraNorm.split(":").map(Number) : [9, 0];
  return istanteLocale(y, m, d, h, mi).toISOString();
}

function eVoloUsa(volo) {
  const p = normalizzaIata(volo?.aeroportoPartenza);
  const a = normalizzaIata(volo?.aeroportoArrivo);
  if ((p && AEROPORTI_USA.has(p)) || (a && AEROPORTI_USA.has(a))) return true;
  const txt = `${volo?.origine || ""} ${volo?.destinazione || ""}`.toLowerCase();
  return /\b(new york|los angeles|miami|chicago|san francisco|boston|washington|stati uniti|usa)\b/.test(txt);
}

/**
 * Ripulisce e arricchisce (solo in modo deterministico) un oggetto volo prima di salvarlo.
 */
export function normalizzaVolo(raw = {}) {
  const testoBase = [raw.titolo, raw.compagnia, raw.numeroVolo, raw.origine, raw.destinazione].filter(Boolean).join(" ");
  const numeroVolo = normalizzaNumeroVolo(raw.numeroVolo) || estraiNumeroVolo(testoBase);
  const compNota = riconosciCompagnia({ compagnia: raw.compagnia, numeroVolo, testo: testoBase });
  const compagnia = compNota ? compNota.nome : pulisciTesto(raw.compagnia, 60);
  const data = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.data || "")) ? raw.data : null;
  const ora = normalizzaOra(raw.ora);
  const partenzaAt = data
    ? isoPartenza(data, ora)
    : (raw.partenzaAt && !Number.isNaN(Date.parse(raw.partenzaAt)) ? new Date(raw.partenzaAt).toISOString() : null);
  const posto = pulisciTesto(raw.posto, 16);
  const postoSelezionato = typeof raw.postoSelezionato === "boolean"
    ? raw.postoSelezionato
    : Boolean(posto);
  // Il check-in online non apre mai a meno di 12 ore dalla partenza (2–3 ore è l'apertura banco aeroporto o la chiusura online).
  const oreEsplicite = Number(raw.checkinOrePrima);
  const checkinOrePrima = Number.isFinite(oreEsplicite) && oreEsplicite >= 12 && oreEsplicite <= 180 * 24
    ? Math.round(oreEsplicite)
    : null;
  const checkinUrl = typeof raw.checkinUrl === "string" && /^https?:\/\//i.test(raw.checkinUrl.trim())
    ? raw.checkinUrl.trim().slice(0, 300)
    : (compNota?.checkinUrl || null);

  const aeroportoPartenza = normalizzaIata(raw.aeroportoPartenza);
  const aeroportoArrivo = normalizzaIata(raw.aeroportoArrivo);

  return {
    compagnia,
    numeroVolo,
    origine: pulisciTesto(raw.origine, 60) || (aeroportoPartenza ? CITTA_PER_IATA[aeroportoPartenza] || null : null),
    destinazione: pulisciTesto(raw.destinazione, 60) || (aeroportoArrivo ? CITTA_PER_IATA[aeroportoArrivo] || null : null),
    aeroportoPartenza,
    aeroportoArrivo,
    data,
    ora,
    oraStimata: !ora && Boolean(data),
    partenzaAt,
    terminal: normalizzaTerminal(raw.terminal),
    gate: pulisciTesto(raw.gate, 20),
    posto,
    postoSelezionato,
    bagaglio: pulisciTesto(raw.bagaglio, 80),
    codice: pulisciTesto(raw.codice, 40),
    checkinOrePrima,
    checkinUrl,
    note: pulisciTesto(raw.note, 200),
    ricercaStato: ["in-attesa", "in-coda-mac", "mac-incompleto", "completata", "fallita-cloud"].includes(raw.ricercaStato) ? raw.ricercaStato : "in-attesa",
    ricercaRichiestaAt: raw.ricercaRichiestaAt || null,
    ricercaFonte: ["mail", "mac-ivy", "cloud", "manuale"].includes(raw.ricercaFonte) ? raw.ricercaFonte : null,
    ricercaCloudTentataAt: raw.ricercaCloudTentataAt || null,
    checkinAvvisatoAt: raw.checkinAvvisatoAt || null,
  };
}

/**
 * Calcola stato, orario esatto di apertura del check-in e spiegazione per un volo.
 */
export function calcolaCheckin(voloRaw, adesso = Date.now()) {
  const nowMs = typeof adesso === "number" ? adesso : Date.parse(adesso);
  const volo = normalizzaVolo(voloRaw);
  const comp = riconosciCompagnia({ compagnia: volo.compagnia, numeroVolo: volo.numeroVolo });
  const partenzaMs = volo.partenzaAt ? Date.parse(volo.partenzaAt) : NaN;

  let orePrima = 24;
  let regolaStimata = false;
  let spiegazione = "Regola standard: 24 ore prima della partenza";

  if (volo.checkinOrePrima) {
    orePrima = volo.checkinOrePrima;
    spiegazione = `${volo.compagnia || "Volo"}: apertura indicata ${formattaOrePrima(orePrima)} prima`;
  } else if (comp) {
    if (comp.checkinOreUsa && eVoloUsa(volo)) {
      orePrima = comp.checkinOreUsa;
      spiegazione = `${comp.nome} (volo USA): apre ${formattaOrePrima(orePrima)} prima`;
    } else if (volo.postoSelezionato) {
      orePrima = comp.checkinOreConPosto ?? comp.checkinOreSenzaPosto;
      spiegazione = comp.checkinOreConPosto !== comp.checkinOreSenzaPosto
        ? `${comp.nome} (posto scelto): apre ${formattaOrePrima(orePrima)} prima`
        : `${comp.nome}: apre ${formattaOrePrima(orePrima)} prima`;
    } else {
      orePrima = comp.checkinOreSenzaPosto;
      spiegazione = comp.checkinOreConPosto !== comp.checkinOreSenzaPosto
        ? `${comp.nome} (senza posto scelto): apre ${formattaOrePrima(orePrima)} prima`
        : `${comp.nome}: apre ${formattaOrePrima(orePrima)} prima`;
    }
  } else {
    regolaStimata = true;
    spiegazione = "Compagnia non riconosciuta: uso 24 ore prima finché non trovo la regola";
  }

  const checkinUrl = volo.checkinUrl
    || comp?.checkinUrl
    || (volo.compagnia ? `https://www.google.com/search?q=${encodeURIComponent(`${volo.compagnia} check-in online`)}` : null);

  if (Number.isNaN(partenzaMs) || Number.isNaN(nowMs)) {
    return {
      volo,
      compagnia: comp,
      orePrima,
      regolaStimata,
      spiegazione,
      checkinUrl,
      partenzaMs: null,
      checkinApreMs: null,
      checkinApreAt: null,
      stato: "incompleto",
    };
  }

  const checkinApreMs = partenzaMs - orePrima * ORA_MS;
  const stato = nowMs >= partenzaMs ? "passato" : nowMs >= checkinApreMs ? "aperto" : "in-attesa";

  return {
    volo,
    compagnia: comp,
    orePrima,
    regolaStimata,
    spiegazione,
    checkinUrl,
    partenzaMs,
    checkinApreMs,
    checkinApreAt: new Date(checkinApreMs).toISOString(),
    stato,
  };
}

export function formattaOrePrima(ore) {
  const n = Number(ore);
  if (!Number.isFinite(n) || n <= 0) return "24 ore";
  if (n >= 48 && n % 24 === 0) {
    const g = n / 24;
    return `${g} giorn${g === 1 ? "o" : "i"}`;
  }
  return `${n} or${n === 1 ? "a" : "e"}`;
}

/**
 * Quali informazioni pubbliche mancano e vale la pena cercare (terminal, compagnia, regola check-in).
 */
export function infoMancantiVolo(voloRaw, adesso = Date.now()) {
  const calc = calcolaCheckin(voloRaw, adesso);
  const v = calc.volo;
  const mancanti = [];
  if (!v.compagnia) mancanti.push("compagnia");
  if (!v.terminal) mancanti.push("terminal");
  if (calc.regolaStimata) mancanti.push("regola_checkin");
  if (!v.aeroportoPartenza && (v.origine || v.numeroVolo)) mancanti.push("aeroporto_partenza");
  return mancanti;
}

/**
 * Ci sono abbastanza dati pubblici per fare una ricerca utile? (evita ricerche inutili su "volo venerdì").
 */
export function eRicercabileVolo(voloRaw) {
  const v = normalizzaVolo(voloRaw);
  if (v.numeroVolo) return true;
  if (v.compagnia && (v.aeroportoPartenza || v.origine || v.aeroportoArrivo || v.destinazione)) return true;
  return false;
}

/**
 * Decide se per questo volo serve:
 * - "mac"   → accodare la ricerca a Ivy sul Mac
 * - "cloud" → paracadute automatico lato server (Mac non si è acceso entro 24h dalla partenza o a ridosso del check-in)
 * - null    → niente da fare ora
 */
export function azioneRicercaVolo(voloRaw, adesso = Date.now(), { macAcceso = false } = {}) {
  const nowMs = typeof adesso === "number" ? adesso : Date.parse(adesso);
  const calc = calcolaCheckin(voloRaw, nowMs);
  const v = calc.volo;
  if (calc.stato === "passato" || calc.stato === "incompleto") return null;
  if (v.ricercaStato === "completata") return null;
  if (!eRicercabileVolo(v)) return null;
  if (infoMancantiVolo(v, nowMs).length === 0) return null;

  const msAllaPartenza = calc.partenzaMs - nowMs;
  const msAlCheckin = calc.checkinApreMs - nowMs;

  const cloudTentataMs = v.ricercaCloudTentataAt ? Date.parse(v.ricercaCloudTentataAt) : NaN;
  const cloudInCooldown = !Number.isNaN(cloudTentataMs) && nowMs - cloudTentataMs < COOLDOWN_RICERCA_CLOUD_ORE * ORA_MS;

  // Paracadute 1: mancano <= 24 ore alla partenza e il Mac non ha ancora completato → cerca subito lato server.
  const entro24hPartenza = msAllaPartenza <= SOGLIA_PARACADUTE_PARTENZA_ORE * ORA_MS;
  // Paracadute 2: mancano <= 2 ore all'apertura del check-in (o è già aperto) e il Mac è spento o in ritardo → cerca lato server prima di avvisare.
  const richiestaMs = v.ricercaRichiestaAt ? Date.parse(v.ricercaRichiestaAt) : NaN;
  const macInAttesaDaPoco = macAcceso && v.ricercaStato === "in-coda-mac" && !Number.isNaN(richiestaMs) && nowMs - richiestaMs < ATTESA_MAC_MINUTI * 60 * 1000;
  const vicinoAlCheckin = msAlCheckin <= SOGLIA_PARACADUTE_CHECKIN_ORE * ORA_MS && !macInAttesaDaPoco;

  if (entro24hPartenza || vicinoAlCheckin) {
    return cloudInCooldown ? null : "cloud";
  }

  // Altrimenti, se non è già in coda su Ivy, passiamolo al Mac.
  // Se il job Mac precedente ha superato 23 ore (TTL di mac_commands = 24h) ed è appena tornato online il Mac,
  // ri-accodiamo subito Ivy invece di aspettare il paracadute cloud delle 24h!
  if (v.ricercaStato === "in-attesa") return "mac";
  if (v.ricercaStato === "in-coda-mac" && macAcceso && !Number.isNaN(richiestaMs) && nowMs - richiestaMs >= 23 * ORA_MS) {
    return "mac";
  }
  return null;
}

/**
 * Vero se il check-in è aperto e non abbiamo ancora mandato l'avviso per questo volo.
 */
export function deveAvvisareCheckin(voloRaw, adesso = Date.now()) {
  const nowMs = typeof adesso === "number" ? adesso : Date.parse(adesso);
  const calc = calcolaCheckin(voloRaw, nowMs);
  if (calc.stato !== "aperto") return false;
  if (calc.volo.checkinAvvisatoAt) return false;
  // Se mancano meno di 30 minuti alla partenza il check-in è ormai chiuso
  if (calc.partenzaMs - nowMs < 30 * 60 * 1000) return false;
  return true;
}

/**
 * Costruisce la richiesta di ricerca con SOLO dati pubblici (scudo privacy: MAI PNR, nome, email, prezzo).
 */
export function promptRicercaVoloPubblico(voloId, voloRaw) {
  const v = normalizzaVolo(voloRaw);
  const compNota = riconosciCompagnia({ compagnia: v.compagnia, numeroVolo: v.numeroVolo });
  const mancanti = infoMancantiVolo(v);
  const righe = [
    `[VOLO:${voloId}]`,
    "Cerca sul web SOLO informazioni pubbliche per questo volo (nessun dato personale):",
    v.compagnia ? `- Compagnia: ${v.compagnia}` : null,
    v.numeroVolo ? `- Numero volo: ${v.numeroVolo}` : null,
    v.aeroportoPartenza || v.origine ? `- Partenza: ${[v.origine, v.aeroportoPartenza].filter(Boolean).join(" / ")}` : null,
    v.aeroportoArrivo || v.destinazione ? `- Arrivo: ${[v.destinazione, v.aeroportoArrivo].filter(Boolean).join(" / ")}` : null,
    v.data ? `- Data: ${v.data}${v.ora ? ` alle ${v.ora}` : ""}` : null,
    `- Posto scelto a pagamento: ${v.postoSelezionato ? "sì" : "no"}`,
    `- Informazioni mancanti da trovare: ${mancanti.join(", ") || "terminal"}`,
    compNota
      ? "- La regola di apertura check-in online della compagnia è già nota: lascia checkinOrePrima a null."
      : "- Per checkinOrePrima indica SOLO le ore prima della partenza in cui apre il CHECK-IN ONLINE (minimo 12, mai l'apertura del banco in aeroporto o la chiusura).",
    "",
    'Rispondi SOLO con un oggetto JSON valido in questa forma esatta (metti null dove non hai certezza, non inventare):',
    '{"compagnia": "nome compagnia o null", "numeroVolo": "es. W4 6123 o null", "aeroportoPartenza": "IATA 3 lettere o null", "aeroportoArrivo": "IATA 3 lettere o null", "terminal": "es. Terminal 1 o null", "checkinOrePrima": numero_ore_apertura_checkin_online_o_null, "checkinUrl": "https://... o null", "note": "1 breve frase IN ITALIANO (max 140 caratteri) con info pratica (es. chiusura check-in o bagaglio), senza ripetere l\'apertura, o null"}',
  ].filter((x) => x !== null);
  return righe.join("\n");
}

/**
 * Riconosce se una richiesta Mac era una ricerca volo automatica (`[VOLO:<id>]`).
 */
export function estraiIdVoloDaPrompt(testo) {
  const m = String(testo || "").match(/\[VOLO:([a-zA-Z0-9_-]{4,80})\]/);
  return m ? m[1] : null;
}

/**
 * Legge e valida la risposta JSON di Ivy o della ricerca cloud per un volo.
 */
export function leggiEsitoRicercaVolo(raw) {
  const s = String(raw || "");
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a === -1 || b <= a) return null;
  let j;
  try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (!j || typeof j !== "object") return null;

  const out = {};
  const comp = pulisciTesto(j.compagnia, 60);
  if (comp) out.compagnia = comp;
  const num = normalizzaNumeroVolo(j.numeroVolo);
  if (num) out.numeroVolo = num;
  const ap = normalizzaIata(j.aeroportoPartenza);
  if (ap) out.aeroportoPartenza = ap;
  const aa = normalizzaIata(j.aeroportoArrivo);
  if (aa) out.aeroportoArrivo = aa;
  const term = normalizzaTerminal(j.terminal);
  if (term) out.terminal = term;
  const ore = Number(j.checkinOrePrima);
  // Mai accettare < 12h da una ricerca web: 2–3h è il banco in aeroporto o la chiusura del check-in online.
  if (Number.isFinite(ore) && ore >= 12 && ore <= 180 * 24) out.checkinOrePrima = Math.round(ore);
  if (typeof j.checkinUrl === "string" && /^https?:\/\//i.test(j.checkinUrl.trim())) out.checkinUrl = j.checkinUrl.trim().slice(0, 300);
  const note = pulisciTesto(j.note, 200);
  if (note) out.note = note;

  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Applica i dati trovati da Ivy/cloud senza sovrascrivere informazioni già presenti e sicure.
 */
export function applicaEsitoRicercaVolo(voloRaw, esito, { fonte = "cloud", adesso = new Date().toISOString() } = {}) {
  const base = normalizzaVolo(voloRaw);
  const compGiaNota = Boolean(riconosciCompagnia({ compagnia: base.compagnia || esito?.compagnia, numeroVolo: base.numeroVolo || esito?.numeroVolo }));
  const patch = {
    ...base,
    compagnia: base.compagnia || esito?.compagnia || null,
    numeroVolo: base.numeroVolo || esito?.numeroVolo || null,
    aeroportoPartenza: base.aeroportoPartenza || esito?.aeroportoPartenza || null,
    aeroportoArrivo: base.aeroportoArrivo || esito?.aeroportoArrivo || null,
    terminal: base.terminal || esito?.terminal || null,
    // Se la compagnia è già nella nostra tabella verificata, non sovrascriviamo le ore di apertura da una ricerca web.
    checkinOrePrima: base.checkinOrePrima || (!compGiaNota ? esito?.checkinOrePrima : null) || null,
    checkinUrl: base.checkinUrl || esito?.checkinUrl || null,
    note: base.note || esito?.note || null,
    ricercaFonte: esito ? fonte : base.ricercaFonte,
  };
  const norm = normalizzaVolo(patch);
  const ancoraMancanti = infoMancantiVolo(norm, Date.parse(adesso) || 0);
  if (esito && ancoraMancanti.length === 0) {
    norm.ricercaStato = "completata";
  } else if (fonte === "mac-ivy") {
    norm.ricercaStato = "mac-incompleto";
  } else {
    norm.ricercaStato = esito ? "completata" : "fallita-cloud";
  }
  if (fonte === "cloud") norm.ricercaCloudTentataAt = adesso;
  return norm;
}

/**
 * Prepara titolo, anteprima breve e messaggio completo per notifica + WhatsApp quando apre il check-in.
 */
export function messaggioCheckinVolo(voloRaw, adesso = Date.now()) {
  const calc = calcolaCheckin(voloRaw, adesso);
  const v = calc.volo;
  const tratta = formattaTratta(v);
  const etichettaVolo = [v.compagnia, v.numeroVolo].filter(Boolean).join(" ") || tratta || "Volo";
  const partenzaStr = v.partenzaAt ? (formatLocal(v.partenzaAt) || `${v.data} ${v.ora || ""}`.trim()) : (v.data || "data da confermare");

  const righe = [
    `✈️ Il check-in è aperto per ${etichettaVolo}!`,
    tratta ? `📍 Tratta: ${tratta}` : null,
    `🕒 Partenza: ${partenzaStr}${v.oraStimata ? " (orario da verificare)" : ""}`,
    v.terminal ? `🚪 Terminal: ${v.terminal}${v.gate ? ` · Gate ${v.gate}` : ""}` : "🚪 Terminal: non indicato (controlla sul tabellone o sull'app della compagnia)",
    v.codice ? `🎫 Codice prenotazione (PNR): ${v.codice}` : null,
    v.posto ? `💺 Posto: ${v.posto}` : `💺 Posto: ${v.postoSelezionato ? "scelto" : "assegnazione gratuita"}`,
    v.bagaglio ? `🎒 Bagaglio: ${v.bagaglio}` : null,
    `ℹ️ ${calc.spiegazione}`,
    v.note ? `📝 ${v.note}` : null,
    calc.checkinUrl ? `🔗 Fai il check-in: ${calc.checkinUrl}` : null,
  ].filter(Boolean);

  return {
    titolo: `Check-in aperto · ${etichettaVolo}`,
    breve: `Check-in aperto: ${etichettaVolo}${v.terminal ? ` (${v.terminal})` : ""}${tratta ? ` · ${tratta}` : ""}`,
    testo: righe.join("\n"),
  };
}

export function formattaTratta(volo) {
  const da = [volo?.origine, volo?.aeroportoPartenza].filter(Boolean).join(" ");
  const a = [volo?.destinazione, volo?.aeroportoArrivo].filter(Boolean).join(" ");
  if (da && a) return `${da} → ${a}`;
  return da || a || "";
}

// ---------- Gestione voli dentro profile.trips (nessuna migrazione database) ----------

const normChiave = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function stessoVolo(prenEsistente, voloNuovo) {
  if (prenEsistente?.tipo !== "volo") return false;
  const e = prenEsistente.volo || {};
  const dataE = e.data || prenEsistente.data || null;
  if (!dataE || !voloNuovo.data || dataE !== voloNuovo.data) return false;
  if (e.numeroVolo && voloNuovo.numeroVolo && e.numeroVolo === voloNuovo.numeroVolo) return true;
  if (e.codice && voloNuovo.codice && e.codice.toUpperCase() === voloNuovo.codice.toUpperCase() && (e.ora || null) === (voloNuovo.ora || null)) return true;
  const t1 = normChiave(formattaTratta(e) || prenEsistente.titolo);
  const t2 = normChiave(formattaTratta(voloNuovo));
  if (t1 && t2 && t1 === t2) return true;
  return false;
}

function unisciDettagliVolo(esistente = {}, nuovo = {}) {
  const e = normalizzaVolo(esistente);
  const n = normalizzaVolo(nuovo);
  const unito = normalizzaVolo({
    ...e,
    compagnia: n.compagnia || e.compagnia,
    numeroVolo: n.numeroVolo || e.numeroVolo,
    origine: n.origine || e.origine,
    destinazione: n.destinazione || e.destinazione,
    aeroportoPartenza: n.aeroportoPartenza || e.aeroportoPartenza,
    aeroportoArrivo: n.aeroportoArrivo || e.aeroportoArrivo,
    data: n.data || e.data,
    ora: n.ora || e.ora,
    terminal: n.terminal || e.terminal,
    gate: n.gate || e.gate,
    posto: n.posto || e.posto,
    postoSelezionato: e.postoSelezionato || n.postoSelezionato,
    bagaglio: n.bagaglio || e.bagaglio,
    codice: n.codice || e.codice,
    checkinOrePrima: n.checkinOrePrima || e.checkinOrePrima,
    checkinUrl: n.checkinUrl || e.checkinUrl,
    note: n.note || e.note,
    ricercaStato: e.ricercaStato,
    ricercaRichiestaAt: e.ricercaRichiestaAt,
    ricercaFonte: e.ricercaFonte,
    ricercaCloudTentataAt: e.ricercaCloudTentataAt,
    checkinAvvisatoAt: e.checkinAvvisatoAt,
  });
  return unito;
}

function titoloPrenotazioneVolo(v) {
  const tratta = formattaTratta(v);
  const head = [v.compagnia, v.numeroVolo].filter(Boolean).join(" ");
  if (head && tratta) return `${head} · ${tratta}`.slice(0, 100);
  return (tratta || head || "Volo").slice(0, 100);
}

function trovaViaggioCompatibile(trips, volo) {
  const dest = normChiave(volo.destinazione || volo.aeroportoArrivo);
  const orig = normChiave(volo.origine || volo.aeroportoPartenza);
  const data = volo.data;
  // 1) Stesso PNR già presente in un viaggio (es. volo di ritorno di un A/R!)
  if (volo.codice) {
    const pnr = volo.codice.toUpperCase();
    const byPnr = trips.find((t) => (t.prenotazioni || []).some((p) => String(p.codice || p.volo?.codice || "").toUpperCase() === pnr));
    if (byPnr) return byPnr;
  }
  // 2) Viaggio con destinazione che combacia e date vicine (±2 giorni)
  for (const t of trips) {
    const tDest = normChiave(t.destination);
    const combaciaPosto = (dest && tDest && (tDest.includes(dest) || dest.includes(tDest)))
      || (orig && tDest && (tDest.includes(orig) || orig.includes(tDest)));
    if (!combaciaPosto) continue;
    if (!data || (!t.dateFrom && !t.dateTo)) return t;
    const dMs = Date.parse(`${data}T12:00:00Z`);
    const fromMs = Date.parse(`${t.dateFrom || t.dateTo}T12:00:00Z`);
    const toMs = Date.parse(`${t.dateTo || t.dateFrom}T12:00:00Z`);
    if (dMs >= fromMs - 2 * 86400000 && dMs <= toMs + 2 * 86400000) return t;
  }
  // 3) Viaggio con date che includono la data del volo
  if (data) {
    for (const t of trips) {
      if (t.dateFrom && t.dateTo && data >= t.dateFrom && data <= t.dateTo) return t;
    }
  }
  return null;
}

/**
 * Inserisce o aggiorna uno o più voli dentro profile.trips.
 * Ritorna { trips, salvati: [{ tripId, prenotazioneId, volo, nuovo }] }.
 */
export function unisciVoliNeiViaggi(tripsEsistenti = [], voliNuovi = [], { nuovoId = () => crypto.randomUUID() } = {}) {
  const trips = (Array.isArray(tripsEsistenti) ? tripsEsistenti : []).map((t) => ({
    ...t,
    prenotazioni: Array.isArray(t.prenotazioni) ? t.prenotazioni.map((p) => ({ ...p })) : [],
  }));
  const salvati = [];

  for (const raw of Array.isArray(voliNuovi) ? voliNuovi : []) {
    const v = normalizzaVolo(raw);
    if (!v.data) continue;

    // Cerca prima se il volo esiste già in qualunque viaggio
    let trovato = null;
    for (const t of trips) {
      const idx = t.prenotazioni.findIndex((p) => stessoVolo(p, v));
      if (idx !== -1) { trovato = { trip: t, idx }; break; }
    }

    if (trovato) {
      const prev = trovato.trip.prenotazioni[trovato.idx];
      const prevVolo = normalizzaVolo(prev.volo || prev);
      const merged = unisciDettagliVolo(prevVolo, v);
      const cambiato = prevVolo.ora !== merged.ora || prevVolo.terminal !== merged.terminal || prevVolo.codice !== merged.codice || prevVolo.numeroVolo !== merged.numeroVolo;
      const pren = {
        ...prev,
        tipo: "volo",
        titolo: titoloPrenotazioneVolo(merged),
        codice: merged.codice || prev.codice || null,
        data: merged.data || prev.data || null,
        volo: merged,
      };
      trovato.trip.prenotazioni[trovato.idx] = pren;
      salvati.push({ tripId: trovato.trip.id, prenotazioneId: pren.id, volo: merged, nuovo: false, cambiato });
      continue;
    }

    let target = trovaViaggioCompatibile(trips, v);
    if (!target) {
      target = {
        id: nuovoId(),
        destination: v.destinazione || v.aeroportoArrivo || v.compagnia || "Volo",
        dateFrom: v.data,
        dateTo: v.data,
        packing: [],
        prenotazioni: [],
        autoDaVolo: true,
      };
      trips.push(target);
    } else {
      // Se agganciamo un ritorno allo stesso viaggio, estendiamo dateTo / dateFrom
      if (!target.dateFrom || v.data < target.dateFrom) target.dateFrom = v.data;
      if (!target.dateTo || v.data > target.dateTo) target.dateTo = v.data;
    }

    const pren = {
      id: nuovoId(),
      tipo: "volo",
      titolo: titoloPrenotazioneVolo(v),
      codice: v.codice || null,
      data: v.data,
      volo: v,
    };
    target.prenotazioni.push(pren);
    salvati.push({ tripId: target.id, prenotazioneId: pren.id, volo: v, nuovo: true });
  }

  return { trips, salvati };
}

/**
 * Estrae l'elenco piatto di tutti i voli presenti in profile.trips.
 */
export function elencaVoliDaViaggi(trips = []) {
  const out = [];
  for (const t of Array.isArray(trips) ? trips : []) {
    for (const p of Array.isArray(t.prenotazioni) ? t.prenotazioni : []) {
      if (p?.tipo !== "volo") continue;
      const volo = normalizzaVolo({
        titolo: p.titolo,
        codice: p.codice,
        data: p.data,
        ...(p.volo && typeof p.volo === "object" ? p.volo : {}),
      });
      out.push({ tripId: t.id, tripDestination: t.destination, prenotazioneId: p.id, titolo: p.titolo, volo });
    }
  }
  return out;
}

/**
 * Aggiorna un singolo volo (per prenotazioneId) dentro profile.trips con una funzione `trasforma(volo)`.
 */
export function aggiornaVoloNeiViaggi(trips = [], prenotazioneId, trasforma) {
  let aggiornato = null;
  const next = (Array.isArray(trips) ? trips : []).map((t) => {
    if (!Array.isArray(t.prenotazioni)) return t;
    let toccato = false;
    const prenotazioni = t.prenotazioni.map((p) => {
      if (p?.id !== prenotazioneId || p?.tipo !== "volo") return p;
      toccato = true;
      const base = normalizzaVolo({ titolo: p.titolo, codice: p.codice, data: p.data, ...(p.volo || {}) });
      const nuovoVolo = normalizzaVolo(trasforma(base));
      aggiornato = nuovoVolo;
      return {
        ...p,
        titolo: titoloPrenotazioneVolo(nuovoVolo),
        codice: nuovoVolo.codice || p.codice || null,
        data: nuovoVolo.data || p.data || null,
        volo: nuovoVolo,
      };
    });
    return toccato ? { ...t, prenotazioni } : t;
  });
  return { trips: next, aggiornato };
}

/**
 * Estrae i dettagli strutturati di un volo da una cattura testuale / WhatsApp / screenshot
 * classificata come evento di calendario. Ritorna null se non sembra un volo o manca la data.
 */
export function estraiVoloDaCattura({ testo = "", titolo = "", dataOra = null, origineVolo = null, destinazioneVolo = null } = {}) {
  const completo = `${testo || ""} ${titolo || ""}`.trim();
  const numeroVolo = estraiNumeroVolo(completo);
  const comp = riconosciCompagnia({ numeroVolo, testo: completo });
  const eVolo = Boolean(origineVolo || destinazioneVolo || numeroVolo || comp || /\b(volo|aereo|imbarco|check-?in)\b/i.test(completo));
  if (!eVolo) return null;

  const d = dataOra ? new Date(dataOra) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  const data = getDateKey(d);
  const ora = new Intl.DateTimeFormat("en-GB", {
    timeZone: getTimezone(),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

  const mTerm = completo.match(/\bterminal\s*([a-z0-9]{1,3})\b/i) || completo.match(/\bT([1-5])\b/);
  const terminal = mTerm ? `Terminal ${mTerm[1].toUpperCase()}` : null;

  const mPnr = completo.match(/\b(?:pnr|codice(?:\s+prenotazione)?|prenotazione)\s*[:#-]?\s*([A-Z0-9]{5,8})\b/i);
  const codice = mPnr ? mPnr[1].toUpperCase() : null;

  const mPosto = completo.match(/\bposto\s+(\d{1,2}[A-F])\b/i);
  const posto = mPosto ? mPosto[1].toUpperCase() : null;
  const senzaPosto = /\b(senza\s+posto|posto\s+(?:casuale|gratuito|random)|non\s+ho\s+scelto\s+il\s+posto)\b/i.test(completo);
  const conPosto = Boolean(posto) || (!senzaPosto && /\b(posto\s+(?:scelto|pagato|selezionato|prenotato)|con\s+posto\s+(?:scelto|selezionato|pagato))\b/i.test(completo));

  const mOre = completo.match(/\bcheck-?in\s+(?:apre\s+)?(\d{1,3})\s*(?:h|ore)\s+prima\b/i);
  const checkinOrePrima = mOre ? Number(mOre[1]) : null;

  const mIata = [...completo.matchAll(/\b([A-Z]{3})\b/g)]
    .map((m) => m[1])
    .filter((c) => !["PNR", "VOL", "ORE", "EUR", "USD", "DEL", "DAL", "CON", "PER", "NON", "UNA", "CHE", "ALL", "THE", "AND", "FOR"].includes(c));
  const aeroportoPartenza = mIata.length >= 2 ? mIata[0] : (origineVolo && /^[A-Z]{3}$/.test(origineVolo.trim()) ? origineVolo.trim() : null);
  const aeroportoArrivo = mIata.length >= 2 ? mIata[1] : (destinazioneVolo && /^[A-Z]{3}$/.test(destinazioneVolo.trim()) ? destinazioneVolo.trim() : null);

  return normalizzaVolo({
    titolo: titolo || testo,
    compagnia: comp?.nome || null,
    numeroVolo,
    origine: origineVolo || null,
    destinazione: destinazioneVolo || null,
    aeroportoPartenza,
    aeroportoArrivo,
    data,
    ora: ora === "00:00" && !/\b00[:.]00\b/.test(completo) ? null : ora,
    terminal,
    posto,
    postoSelezionato: conPosto,
    codice,
    checkinOrePrima,
  });
}

/**
 * Riconosce eventuali voli futuri presenti sul Calendario (appuntamenti Jarvis o calendari iCal
 * esterni come Apple/Google Calendar), es. "Volo W4 6803, TRN - FCO".
 */
export function voliDaEventiCalendario(eventi = [], adesso = Date.now()) {
  const nowMs = typeof adesso === "number" ? adesso : Date.parse(adesso);
  const out = [];
  for (const ev of Array.isArray(eventi) ? eventi : []) {
    if (!ev?.title || !ev?.start) continue;
    if (/\b(pallavolo|palla a volo|parapendio|mongolfiera|simulatore di volo|corso di volo|scuola di volo)\b/i.test(ev.title)) continue;
    const startMs = Date.parse(ev.start);
    if (Number.isNaN(startMs) || (!Number.isNaN(nowMs) && startMs <= nowMs)) continue;
    const mTermLoc = typeof ev.location === "string"
      ? (ev.location.match(/\bterminal\s*([a-z0-9]{1,3})\b/i) || ev.location.match(/\bT([1-5])\b/))
      : null;
    const volo = estraiVoloDaCattura({
      testo: ev.title,
      titolo: ev.title,
      dataOra: ev.allDay ? `${getDateKey(new Date(startMs))}T00:00:00Z` : ev.start,
    });
    if (!volo) continue;
    if (!volo.terminal && mTermLoc) volo.terminal = `Terminal ${mTermLoc[1].toUpperCase()}`;
    if (ev.allDay) {
      volo.ora = null;
      volo.oraStimata = true;
    }
    out.push(volo);
  }
  return out;
}
