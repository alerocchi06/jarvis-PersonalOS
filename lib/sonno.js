// Le ore di sonno dai campioni grezzi di Apple Salute (10 nov 2026). Scorciatoie fa male i conti: le fasi (Core, Profondo, REM) si
// sovrappongono ai campioni "a letto" e "sveglio", e sommare le durate conta due volte lo stesso minuto. La Scorciatoia manda allora
// l'elenco così com'è, una riga per campione ("inizio|fine|fase", righe separate da a capo, da ";" o da "~") e il conto lo fa
// il server: si prendono solo i campioni di sonno vero, si UNISCONO le sovrapposizioni e si sommano i minuti rimasti.
// Pura: nessuna lettura, nessun tempo corrente.

const NON_SONNO = /\b(in ?bed|a letto|nel letto|awake|sveglio|svegli[ao]|wake)\b/i;   // "a letto" e "sveglio" non sono sonno
const MAX_CAMPIONI = 400;
const PAUSA_STESSA_NOTTE_MS = 2 * 3600000;   // fino a 2 ore tra due campioni = la stessa notte

function tempo(s) {
  const t = Date.parse(String(s).trim().replace(" ", "T"));
  return Number.isFinite(t) ? t : null;
}

// testo: stringa con le righe, oppure una lista [{ start, end, stage? }]. Restituisce { ore, minuti, campioni, scartati } oppure { errore }.
export function oreDiSonno(testo) {
  let righe;
  if (Array.isArray(testo)) righe = testo.map((r) => (r && typeof r === "object" ? [r.start, r.end, r.stage ?? r.fase ?? ""] : null));
  else if (typeof testo === "string") righe = testo.split(/[\n;~]+/).map((l) => l.trim()).filter(Boolean).map((l) => l.split("|").map((x) => x.trim()));
  else return { errore: "servono i campioni di sonno (testo o lista)" };
  if (righe.length === 0) return { errore: "nessun campione di sonno" };
  if (righe.length > MAX_CAMPIONI) return { errore: `troppi campioni (massimo ${MAX_CAMPIONI})` };

  const intervalli = [];
  let scartati = 0;
  for (const r of righe) {
    if (!r || r.length < 2) { scartati++; continue; }
    const a = tempo(r[0]), b = tempo(r[1]);
    const fase = String(r[2] ?? "");
    if (a == null || b == null || b <= a) { scartati++; continue; }
    if (NON_SONNO.test(fase)) { scartati++; continue; }
    intervalli.push([a, b]);
  }
  if (intervalli.length === 0) return { errore: "nessun campione di sonno valido (date non lette o solo 'a letto'/'sveglio')", scartati };

  // unione delle sovrapposizioni: ogni minuto conta una volta sola
  intervalli.sort((x, y) => x[0] - y[0]);
  const uniti = [];
  for (const [a, b] of intervalli) {
    const ultimo = uniti[uniti.length - 1];
    if (ultimo && a <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], b);
    else uniti.push([a, b]);
  }
  // Le sessioni: campioni separati da meno di 2 ore sono la stessa notte (un risveglio non la spezza); più lontani sono un'altra sessione
  // (un pisolino, il sonno di un altro momento). "Stanotte" è la sessione più lunga: i pisolini non entrano nel totale.
  const sessioni = [];
  for (const [a, b] of uniti) {
    const ultima = sessioni[sessioni.length - 1];
    if (ultima && a - ultima.fine <= PAUSA_STESSA_NOTTE_MS) { ultima.fine = b; ultima.dormito += b - a; }
    else sessioni.push({ inizio: a, fine: b, dormito: b - a });
  }
  const notte = sessioni.reduce((m, x) => (x.dormito > m.dormito ? x : m), sessioni[0]);
  const minuti = Math.round(notte.dormito / 60000);
  const pisolini = Math.round((uniti.reduce((t, [a, b]) => t + (b - a), 0) - notte.dormito) / 60000);
  if (minuti > 16 * 60) return { errore: `più di 16 ore di sonno (${Math.round(minuti / 60)}): probabilmente è più di una notte`, scartati };
  return { ore: Math.round((minuti / 60) * 100) / 100, minuti, campioni: intervalli.length, scartati, sessioni: sessioni.length, pisolini };
}

// Le durate dei campioni di sonno come le scrive Scorciatoie ("Durata" di ogni campione di Salute, una per riga):
// "10:32" = 10 min 32 s, "59:15", "1:33:24" = 1 h 33 min 24 s, "30" = 30 s. Si sommano tutte. Non si possono unire le sovrapposizioni
// (non ci sono gli orari): per un conto esatto serve mandare inizio, fine e fase (sonnoCampioni, vedi oreDiSonno). Pura.
export function oreDaDurate(testo) {
  if (typeof testo !== "string") return { errore: "servono le durate come testo" };
  const pezzi = testo.split(/[\n;~]+/).map((x) => x.trim()).filter(Boolean);
  if (pezzi.length === 0) return { errore: "nessuna durata" };
  if (pezzi.length > MAX_CAMPIONI) return { errore: `troppe durate (massimo ${MAX_CAMPIONI})` };
  let secondi = 0;
  let validi = 0;
  for (const p of pezzi) {
    const parti = p.split(":").map((x) => x.trim().replace(",", "."));
    if (parti.length > 3 || parti.some((x) => x === "" || !Number.isFinite(Number(x)) || Number(x) < 0)) continue;
    const n = parti.map(Number);
    const s = n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n.length === 2 ? n[0] * 60 + n[1] : n[0];
    secondi += s;
    validi++;
  }
  if (validi === 0) return { errore: "nessuna durata leggibile (servono righe come 10:32 o 1:33:24)" };
  const minuti = Math.round(secondi / 60);
  if (minuti > 16 * 60) return { errore: `più di 16 ore (${Math.round(minuti / 60)}): probabilmente è più di una notte` };
  return { ore: Math.round((minuti / 60) * 100) / 100, minuti, campioni: validi, scartati: pezzi.length - validi };
}
