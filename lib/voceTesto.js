// Prepara un testo italiano per la lettura a voce (Deepgram / Azure / ElevenLabs):
// trasforma numeri, euro, decimali (con virgola o punto), percentuali, orari, date,
// unità di misura (g, gr, kcal, kg, ml, h, min, km/h, bpm…) e simboli in parole
// italiane naturali. Include anche `estraiFrasiPronte` per iniziare a leggere già
// dalla prima frase mentre Jarvis sta ancora scrivendo il resto.

const UNITA = ["", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const DECINE = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const ORDINALI = { 1: "primo", 2: "secondo", 3: "terzo", 4: "quarto", 5: "quinto" };

export function numeroInItaliano(n) {
  const num = Math.trunc(Number(n));
  if (!Number.isFinite(num) || num < 0) return String(n);
  if (num === 0) return "zero";
  if (num >= 1_000_000_000) return String(num);

  if (num >= 1_000_000) {
    const m = Math.floor(num / 1_000_000);
    const r = num % 1_000_000;
    const pref = m === 1 ? "un milione" : `${numeroInItaliano(m)} milioni`;
    return r ? `${pref} ${numeroInItaliano(r)}` : pref;
  }
  if (num >= 1000) {
    const k = Math.floor(num / 1000);
    const r = num % 1000;
    const pref = k === 1 ? "mille" : `${numeroInItaliano(k)}mila`;
    return r ? `${pref}${numeroInItaliano(r)}` : pref;
  }
  if (num >= 100) {
    const c = Math.floor(num / 100);
    const r = num % 100;
    const base = c === 1 ? "cento" : `${UNITA[c]}cento`;
    if (!r) return base;
    const resto = numeroInItaliano(r);
    return resto.startsWith("ottant") ? `${base.slice(0, -1)}${resto}` : `${base}${resto}`;
  }
  if (num >= 20) {
    const d = Math.floor(num / 10);
    const u = num % 10;
    let dec = DECINE[d];
    if (u === 1 || u === 8) dec = dec.slice(0, -1); // ventuno, ventotto, trentuno...
    if (u === 3) return `${dec}tré`;
    return `${dec}${UNITA[u]}`;
  }
  return UNITA[num];
}

function pulisciInt(intero) {
  return Number(String(intero).replace(/\./g, ""));
}

function leggiSegno(segno) {
  if (segno === "+") return "più ";
  if (segno === "-") return "meno ";
  return "";
}

function leggiDecimale(segno, intero, dec) {
  const pref = leggiSegno(segno);
  const intParole = numeroInItaliano(pulisciInt(intero));
  const zeriMatch = dec.match(/^(0+)(.+)$/);
  if (zeriMatch) {
    const zeri = Array.from(zeriMatch[1], () => "zero").join(" ");
    const resto = Number(zeriMatch[2]);
    return `${pref}${intParole} virgola ${zeri} ${numeroInItaliano(resto)}`;
  }
  return `${pref}${intParole} virgola ${numeroInItaliano(Number(dec))}`;
}

function leggiEuro(segno, intero, dec) {
  const pref = leggiSegno(segno);
  const eurN = pulisciInt(intero);
  const eurParole = eurN === 1 ? "un euro" : `${numeroInItaliano(eurN)} euro`;
  if (dec == null || dec === "") return `${pref}${eurParole}`;
  const centStr = dec.length === 1 ? `${dec}0` : dec;
  const centN = Number(centStr);
  if (centN === 0) return `${pref}${eurParole}`;
  if (centN < 10) {
    return `${pref}${eurParole} e ${centN === 1 ? "un centesimo" : `${numeroInItaliano(centN)} centesimi`}`;
  }
  return `${pref}${eurParole} e ${numeroInItaliano(centN)}`;
}

// Unità di misura: [singolare, plurale, formaUno]
const UNITA_MISURA = {
  "mg/dl": ["milligrammo per decilitro", "milligrammi per decilitro", "un"],
  "km/h": ["chilometro orario", "chilometri orari", "un"],
  "kcal/giorno": ["caloria al giorno", "calorie al giorno", "una"],
  "g/giorno": ["grammo al giorno", "grammi al giorno", "un"],
  "€/mese": ["euro al mese", "euro al mese", "un"],
  "€/anno": ["euro all'anno", "euro all'anno", "un"],
  kcal: ["caloria", "calorie", "una"],
  cal: ["caloria", "calorie", "una"],
  kg: ["chilo", "chili", "un"],
  mg: ["milligrammo", "milligrammi", "un"],
  gr: ["grammo", "grammi", "un"],
  g: ["grammo", "grammi", "un"],
  ml: ["millilitro", "millilitri", "un"],
  cl: ["centilitro", "centilitri", "un"],
  lt: ["litro", "litri", "un"],
  l: ["litro", "litri", "un"],
  km: ["chilometro", "chilometri", "un"],
  cm: ["centimetro", "centimetri", "un"],
  mm: ["millimetro", "millimetri", "un"],
  mt: ["metro", "metri", "un"],
  m: ["metro", "metri", "un"],
  bpm: ["battito al minuto", "battiti al minuto", "un"],
  min: ["minuto", "minuti", "un"],
  sec: ["secondo", "secondi", "un"],
  h: ["ora", "ore", "un'"],
  gg: ["giorno", "giorni", "un"],
  "°c": ["grado", "gradi", "un"],
  "°": ["grado", "gradi", "un"],
};

function leggiConUnita(segno, intero, dec, rawUnita) {
  const chiave = rawUnita.toLowerCase().replace(/\.$/, "");
  const info = UNITA_MISURA[chiave];
  if (!info) return null;
  const [sing, plur, uno] = info;
  if (dec != null) {
    return `${leggiDecimale(segno, intero, dec)} ${plur}`;
  }
  const n = pulisciInt(intero);
  const pref = leggiSegno(segno);
  if (n === 1) return `${pref}${uno === "un'" ? `un'${sing}` : `${uno} ${sing}`}`;
  return `${pref}${numeroInItaliano(n)} ${plur}`;
}

function leggiData(g, m, a) {
  const giorno = Number(g);
  const mese = MESI[Number(m)];
  if (!mese || giorno < 1 || giorno > 31) return null;
  const gParole = giorno === 1 ? "primo" : numeroInItaliano(giorno);
  return a ? `${gParole} ${mese} ${numeroInItaliano(Number(a))}` : `${gParole} ${mese}`;
}

// Rimuove blocchi <think> (modelli di ragionamento), codice, link lunghi, markdown ed emoji
// che fanno balbettare le voci neurali, e aggiunge pause pulite tra le righe degli elenchi.
export function rimuoviThink(s) {
  return String(s || "")
    .replace(/<think>[\s\S]*?<\/think>\s*/gi, "")
    .replace(/^[\s\S]*?<\/think>\s*/i, "")
    .trim();
}

function pulisciSimboli(s) {
  let t = rimuoviThink(s)
    .replace(/```[\s\S]*?```/g, " codice omesso. ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\bwww\.\S+/gi, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "");
  const righe = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (righe.length > 1) {
    t = righe.map((l) => (/[.!?:;]$/.test(l) ? l : `${l}.`)).join(" ");
  }
  return t
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/[\uFE0F\u200D]/g, "")
    .replace(/[*_`#~|]/g, " ")
    .replace(/\(\s*([^)]*?)\s*\)/g, ", $1, ")
    .replace(/\s*[·•–—]\s*/g, ", ")
    .replace(/\s*→\s*/g, " a ");
}

export function preparaTestoVoce(testo, lingua = "it") {
  if (typeof testo !== "string") return "";
  let s = testo.trim();
  if (!s) return "";
  if (lingua !== "it") return s;

  s = pulisciSimboli(s);

  // Sigle comuni prima dei numeri
  s = s.replace(/\bF1\b/g, "Formula uno");
  s = s.replace(/\bAteneo\b/gi, "Università");
  s = s.replace(/\bHRV\b/g, "variabilità cardiaca");
  s = s.replace(/\bvs\.?\b/gi, "contro");
  s = s.replace(/\bca\.\s*/gi, "circa ");
  s = s.replace(/\bn[°.]\s*(?=\d)/gi, "numero ");
  s = s.replace(/\bmax\b/gi, "massimo");

  // 1) Date italiane (11/12/2026) e ISO (2026-12-11)
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (all, g, m, a) => leggiData(g, m, a) || all);
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, a, m, g) => leggiData(g, m, a) || all);

  // 2) Ordinali tipo "1° dicembre", "2° posto" (prima di ° = gradi!)
  s = s.replace(/\b([1-5])°(?!\s*C\b)(?=\s+[a-zàèéìòù])/gi, (_, n) => ORDINALI[Number(n)] || `${n}°`);
  s = s.replace(/\b1ª\b/g, "prima");

  // 3) Orari (14:30 -> "quattordici e trenta", 14:00 -> "quattordici", 09:05 -> "nove e cinque")
  s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (all, h, m) => {
    const hn = Number(h), mn = Number(m);
    if (hn > 23 || mn > 59) return all;
    const hParole = numeroInItaliano(hn);
    return mn === 0 ? hParole : `${hParole} e ${numeroInItaliano(mn)}`;
  });

  // 4) Ore + minuti compatti: "1h 30", "2h 15"
  s = s.replace(/(?<![\dA-Za-z])(\d+)\s*h\s+(\d{1,2})\b/gi, (_, h, m) => {
    const hn = Number(h), mn = Number(m);
    const hParte = hn === 1 ? "un'ora" : `${numeroInItaliano(hn)} ore`;
    return mn === 0 ? hParte : `${hParte} e ${numeroInItaliano(mn)}`;
  });

  // 5) Euro al mese / all'anno ("15,99 €/mese", "99 €/anno")
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})*|\d+)(?:[,.](\d{1,2}))?\s*€\/(mese|anno)\b/gi, (_, seg, intP, dec, per) =>
    `${leggiEuro(seg, intP, dec)} ${per.toLowerCase() === "mese" ? "al mese" : "all'anno"}`,
  );

  // 6) Euro prima del numero: "€ 15,99", "-€ 12,50", "€ 1.250,50", "€ 42"
  s = s.replace(/(?<![\dA-Za-z])(?:([+-])\s*)?€\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:[,.](\d{1,2}))?(?!\d)/g, (_, seg, intP, dec) =>
    leggiEuro(seg, intP, dec),
  );

  // 7) Euro dopo il numero: "15,99 €", "1.250,50€", "15,50 euro", "42 €"
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})*|\d+)(?:[,.](\d{1,2}))?\s*(?:€|euro\b)/gi, (_, seg, intP, dec) =>
    leggiEuro(seg, intP, dec),
  );

  // 8) Percentuali: "+12,5%", "-3,2%", "20%"
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})*|\d+)(?:[,.](\d+))?\s*%/g, (_, seg, intP, dec) =>
    dec != null ? `${leggiDecimale(seg, intP, dec)} percento` : `${leggiSegno(seg)}${numeroInItaliano(pulisciInt(intP))} percento`,
  );

  // 9) Rapporti tra numeri: "1200/2200" o "3/5" -> "milleduecento su duemiladuecento"
  s = s.replace(/(?<![\dA-Za-z])(\d{1,3}(?:\.\d{3})*|\d+)\s*\/\s*(\d{1,3}(?:\.\d{3})*|\d+)(?!\d)/g, (_, a, b) =>
    `${numeroInItaliano(pulisciInt(a))} su ${numeroInItaliano(pulisciInt(b))}`,
  );

  // 10) Numeri con unità di misura (virgola o punto decimale 1-2 cifre, mai confuso col punto delle migliaia a 3 cifre)
  s = s.replace(
    /(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})*|\d+)(?:(?:,(\d+))|(?:\.(\d{1,2}))(?!\d))?\s*((?:mg\/dl|km\/h|kcal\/giorno|g\/giorno|kcal|cal|kg|mg|gr\.?|ml|cl|lt\.?|km|cm|mm|mt\.?|bpm|min|sec|gg|[glmh])\b|°c\b|°)/gi,
    (all, seg, intP, decV, decP, u) => leggiConUnita(seg, intP, decV ?? decP ?? null, u) || all,
  );

  // 11) Intervalli numerici: "15-20" -> "quindici, venti"
  s = s.replace(/(?<![\dA-Za-z])(\d{1,3}(?:\.\d{3})*|\d+)-(\d{1,3}(?:\.\d{3})*|\d+)(?!\d)/g, (_, a, b) =>
    `${numeroInItaliano(pulisciInt(a))}, ${numeroInItaliano(pulisciInt(b))}`,
  );

  // 12) Decimali rimasti con virgola ("82,4", "0,05") o punto a 1-2 cifre ("6.8 ore", "82.4")
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})*|\d+),(\d+)(?!\d)/g, (_, seg, intP, dec) =>
    leggiDecimale(seg, intP, dec),
  );
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d+)\.(\d{1,2})(?!\d)/g, (_, seg, intP, dec) =>
    leggiDecimale(seg, intP, dec),
  );

  // 13) Tutti i numeri interi rimasti (anche con punto delle migliaia: "10.500", "42", "-5")
  s = s.replace(/(?<![\dA-Za-z])([+-])?(\d{1,3}(?:\.\d{3})+|\d+)(?!\d)/g, (_, seg, intP) =>
    `${leggiSegno(seg)}${numeroInItaliano(pulisciInt(intP))}`,
  );

  // 14) Abbreviazioni e simboli rimasti isolati
  s = s.replace(/\bkcal\b/gi, "calorie");
  s = s.replace(/\becc\./gi, "eccetera");
  s = s.replace(/\bes\./gi, "per esempio");
  s = s.replace(/\be\/o\b/gi, "e o");
  s = s.replace(/€/g, " euro").replace(/%/g, " percento");

  // Pulizia punteggiatura doppia creata da parentesi/simboli
  return s
    .replace(/\s+,/g, ",")
    .replace(/,\s*,+/g, ",")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/:\s*,/g, ":")
    .replace(/^\s*,\s*/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// Estrae le frasi complete pronte da leggere in streaming mentre l'AI sta ancora scrivendo.
// Non spezza sui punti dentro i numeri (1.350, 6.8) né su abbreviazioni comuni (es., ecc., dott.).
const ABBR = /(?:^|\s)(?:es|ecc|ca|dott|prof|sig|pag|min|max|n)\.$/i;

export function estraiFrasiPronte(buffer, { minChars = 24 } = {}) {
  if (typeof buffer !== "string" || !buffer) return { frasi: [], resto: "" };
  const frasi = [];
  let start = 0;
  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i];
    const next = buffer[i + 1];
    const fineFrase =
      ch === "\n" ||
      ((ch === "." || ch === "!" || ch === "?") &&
        (next === " " || next === "\n" || next === "\t") &&
        !(ch === "." && i > 0 && /\d/.test(buffer[i - 1]) && next && /\d/.test(next)));
    if (!fineFrase) continue;
    const pezzo = buffer.slice(start, i + 1).trim();
    if (!pezzo) { start = i + 1; continue; }
    if (ch === "." && ABBR.test(pezzo)) continue;
    if (pezzo.length < minChars && ch !== "\n") continue;
    frasi.push(pezzo);
    start = i + 1;
  }
  return { frasi, resto: buffer.slice(start).trimStart() };
}

// Unisce le micro-frasi troppo corte (es. "Certo!", "Ecco fatto.") alla frase successiva
// per evitare pause robotiche all'inizio e risparmiare richieste vocali.
export function unisciFrasiCorte(frasi = [], minChars = 22) {
  const out = [];
  let inCoda = "";
  for (const raw of frasi || []) {
    const f = String(raw || "").trim();
    if (!f) continue;
    inCoda = inCoda ? `${inCoda} ${f}` : f;
    if (inCoda.length >= minChars) {
      out.push(inCoda);
      inCoda = "";
    }
  }
  if (inCoda) {
    if (out.length > 0 && inCoda.length < minChars) out[out.length - 1] = `${out[out.length - 1]} ${inCoda}`;
    else out.push(inCoda);
  }
  return out;
}
