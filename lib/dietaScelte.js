// I pasti della dieta spesso offrono alternative ("pasta con pomodoro oppure riso in bianco", "yogurt o frutta").
// Registrarli tutti insieme contava ogni alternativa come mangiata: le calorie sforavano. Qui il testo si divide in
// pezzi fissi e pezzi "a scelta"; l'utente sceglie, e al pasto registrato arriva solo ciò che ha scelto. Pura, provata.
//
// Due modi:
//  - "a due livelli" (schede lette dopo il 18 nov 2026, e ogni testo con "oppure" senza ";"): prima si sceglie fra le alternative grandi
//    separate da "oppure" (ognuna con i suoi componenti separati da virgola), poi, dentro quella scelta, le piccole scelte "o".
//  - semplice (testi vecchi): pezzi separati da ; + virgola, con "o"/"oppure"/" / " come alternative del pezzo.

// Divide in segmenti ai separatori di elenco (; + virgola seguita da spazio, e " con "), ma non dentro le parentesi.
// Ogni segmento ricorda il separatore che lo precedeva, per rimettere insieme il testo com'era.
function segmenti(testo) {
  const out = [];
  let profondita = 0;
  let corrente = "";
  let sep = "";
  const chiudi = (prossimo) => { if (corrente.trim()) out.push({ testo: corrente.trim(), sep }); corrente = ""; sep = prossimo; };
  for (let i = 0; i < testo.length; ) {
    const c = testo[i];
    if (c === "(") profondita++;
    else if (c === ")") profondita = Math.max(0, profondita - 1);
    if (profondita === 0) {
      if (c === ";") { chiudi("; "); i++; continue; }
      if (c === "+") { chiudi(" + "); i++; continue; }
      if (c === "," && /\s/.test(testo[i + 1] || "")) { chiudi(", "); i++; continue; }
      const con = /\s/.test(c) ? testo.slice(i).match(/^\s+con\s+/i) : null;
      if (con && corrente.trim()) { chiudi(" con "); i += con[0].length; continue; }
    }
    corrente += c;
    i++;
  }
  chiudi("");
  return out;
}

// Divide fuori dalle parentesi con una regex che include gli spazi attorno al separatore.
function dividi(testo, re) {
  const out = [];
  let profondita = 0;
  let corrente = "";
  for (let i = 0; i < testo.length; ) {
    const c = testo[i];
    if (c === "(") profondita++;
    else if (c === ")") profondita = Math.max(0, profondita - 1);
    if (profondita === 0 && /\s/.test(c) && corrente.trim()) {
      const m = testo.slice(i).match(re);
      if (m) { out.push(corrente); corrente = ""; i += m[0].length; continue; }
    }
    corrente += c;
    i++;
  }
  out.push(corrente);
  return out.map((s) => s.trim().replace(/[,;]$/, "").trim()).filter(Boolean);
}

const RE_PICCOLA = /^\s+(?:oppure|o|\/)\s+/;       // "o" minuscola (una "O" maiuscola in frase non è un "oppure")
const RE_GRANDE = /^\s+oppure\s+/i;

function alternative(segmento) {
  const out = dividi(segmento, RE_PICCOLA);
  return out.length ? out : [segmento];
}

function partiSemplici(testo) {
  const parti = [];
  for (const { testo: seg, sep } of segmenti(testo)) {
    const inizio = seg.match(/^(?:oppure|o)\s+(.+)$/i);
    if (inizio && parti.length) {
      const ultima = parti[parti.length - 1];
      const nuove = alternative(inizio[1]);
      if (ultima.opzioni) ultima.opzioni.push(...nuove);
      else parti[parti.length - 1] = { opzioni: [ultima.fisso, ...nuove], sep: ultima.sep };
      continue;
    }
    const alt = alternative(seg);
    parti.push(alt.length > 1 ? { opzioni: alt, sep } : { fisso: alt[0] || seg, sep });
  }
  return parti;
}

// La colazione tipica: "latte o yogurt con A oppure B oppure C oppure pane con affettato…". Il latte/yogurt è in comune a A, B e C
// (sono accompagnamenti: fette, biscotti, cereali): si sceglie prima Dolce o Salata, poi latte o yogurt, poi cosa ci si mangia insieme.
// Vale solo se la prima alternativa comincia con latte/yogurt/tè e ha un "con", e le seguenti, almeno una, non hanno "con".
function raggruppaDolce(grandi) {
  if (!/^(latte|yogurt|tè|te |caffè)/i.test(grandi[0])) return null;
  const conPrimo = dividi(grandi[0], /^\s+con\s+/i);
  if (conPrimo.length < 2) return null;
  const accompagnamenti = [conPrimo.slice(1).join(" con ")];
  let n = 1;
  while (n < grandi.length && dividi(grandi[n], /^\s+con\s+/i).length === 1) { accompagnamenti.push(grandi[n]); n++; }
  if (accompagnamenti.length < 2) return null;
  const altre = grandi.slice(n);
  const dolce = [...partiSemplici(conPrimo[0]), { opzioni: accompagnamenti, dentro: accompagnamenti.map((a) => partiSemplici(a)), sep: " con " }];
  return {
    opzioni: ["Dolce", ...altre],
    etichette: ["Dolce", ...altre.map((a, i) => (altre.length === 1 ? "Salata" : a))],
    dentro: [dolce, ...altre.map((a) => partiSemplici(a))],
  };
}

// → [{ fisso } | { opzioni: [..], etichette?: [..], dentro?: [parti per ogni opzione] }]
// chiave: la chiave del pasto; gli spuntini non hanno scelte (sono quasi uguali fra loro): il testo resta intero.
export function partiPasto(testo, chiave = "") {
  const t = String(testo || "").trim();
  if (/^spuntino/.test(chiave)) return [{ fisso: t, sep: "" }];
  if (!t.includes(";")) {
    const grandi = dividi(t, RE_GRANDE);
    if (grandi.length > 1) return [raggruppaDolce(grandi) || { opzioni: grandi, dentro: grandi.map((g) => partiSemplici(g)) }];
  }
  return partiSemplici(t);
}

export function haScelte(testo, chiave = "") {
  return partiPasto(testo, chiave).some((p) => p.opzioni);
}

// scelte: { [chiave]: indiceOpzione }, chiave = "2" per il pezzo 2, "2.1.0" per il pezzo 0 dentro l'opzione 1 del pezzo 2.
export function scelteComplete(parti, scelte = {}, prefisso = "") {
  return parti.every((p, i) => {
    if (!p.opzioni) return true;
    const k = `${prefisso}${i}`;
    const j = scelte[k];
    if (!(Number.isInteger(j) && j >= 0 && j < p.opzioni.length)) return false;
    return p.dentro ? scelteComplete(p.dentro[j], scelte, `${k}.${j}.`) : true;
  });
}

function componi(parti, scelte, prefisso) {
  return parti.map((p, i) => {
    let t;
    if (!p.opzioni) t = p.fisso;
    else {
      const k = `${prefisso}${i}`;
      const j = Number.isInteger(scelte[k]) && scelte[k] >= 0 && scelte[k] < p.opzioni.length ? scelte[k] : 0;
      t = p.dentro ? componi(p.dentro[j], scelte, `${k}.${j}.`) : p.opzioni[j];
    }
    return (i > 0 ? p.sep || ", " : "") + t;
  }).join("");
}

// Il testo del pasto come mangiato davvero. Un pezzo non ancora scelto prende la prima opzione (serve solo per il contesto delle stime).
export function testoDelPasto(testo, scelte = {}, chiave = "") {
  const parti = partiPasto(testo, chiave);
  if (!parti.some((p) => p.opzioni)) return String(testo || "").trim();
  return componi(parti, scelte, "");
}
