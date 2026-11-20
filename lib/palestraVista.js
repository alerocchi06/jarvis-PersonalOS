// La Palestra "alla Lyfta" (14 nov 2026): la forma dei dati che serve alla pagina. Pura: niente rete. Prende i giorni di /api/health
// ([{ date, workouts: [{ exercise, sets, reps, weight, serie?, allenamento?, at }] }]) e li rende come li mostra Lyfta: gli allenamenti
// come schede (titolo, data, durata, volume, esercizi), la settimana a pallini, i progressi di ogni esercizio.

const LETTERE = ["L", "M", "M", "G", "V", "S", "D"];

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const ordinaPerOra = (a, b) => String(a.at || "").localeCompare(String(b.at || ""));

// Le serie di una voce: se ci sono (Lyfta) quelle vere, altrimenti N serie uguali ("3 × 10 a 50 kg").
export function serieDi(voce) {
  if (Array.isArray(voce.serie) && voce.serie.length) return voce.serie.map((s) => ({ reps: n(s.reps), peso: s.weight != null ? n(s.weight) : null }));
  return Array.from({ length: Math.max(1, n(voce.sets)) }, () => ({ reps: n(voce.reps), peso: voce.weight != null ? n(voce.weight) : null }));
}

// La serie "migliore": il peso più alto; a parità, più ripetizioni.
export function serieMigliore(serie) {
  return serie.reduce((a, s) => ((s.peso ?? 0) > (a.peso ?? 0) || ((s.peso ?? 0) === (a.peso ?? 0) && s.reps > a.reps) ? s : a), serie[0] || { reps: 0, peso: null });
}

// Massimale stimato (formula di Epley): peso × (1 + ripetizioni / 30). Solo con un peso vero.
export function stima1RM(peso, reps) {
  if (!(peso > 0) || !(reps > 0)) return null;
  return Math.round(peso * (1 + reps / 30));
}

// Il confronto fra due giorni dello stesso esercizio: il massimale stimato se c'è un peso, altrimenti le ripetizioni.
function punteggioVoce(voce) {
  const m = serieMigliore(serieDi(voce));
  return m.peso > 0 ? stima1RM(m.peso, m.reps) : m.reps;
}

// Per ogni voce: "nuovo" (la prima volta che fai quell'esercizio), "record" (meglio di tutte le volte prima) o niente. Chiave: data|ora|nome.
export function statiRecord(rows) {
  const migliori = new Map();
  const out = new Map();
  for (const r of (rows || []).slice().sort((a, b) => a.date.localeCompare(b.date))) {
    for (const v of (Array.isArray(r.workouts) ? r.workouts : []).slice().sort(ordinaPerOra)) {
      const k = String(v.exercise || "").trim().toLowerCase();
      const p = punteggioVoce(v);
      const prima = migliori.get(k);
      out.set(`${r.date}|${v.at}|${v.exercise}`, prima == null ? "nuovo" : p > prima ? "record" : null);
      if (prima == null || p > prima) migliori.set(k, p);
    }
  }
  return out;
}

// Gli allenamenti come schede, dal più recente. Una scheda = un giorno + un allenamento di Lyfta (stesso id); le voci scritte a mano
// dello stesso giorno stanno in una scheda a parte ("Allenamento").
export function allenamentiPerGiorno(rows) {
  const stati = statiRecord(rows);
  const gruppi = new Map();
  for (const r of rows || []) {
    for (const v of Array.isArray(r.workouts) ? r.workouts : []) {
      const chiave = `${r.date}|${v.allenamento?.id ?? "manuale"}`;
      if (!gruppi.has(chiave)) gruppi.set(chiave, { data: r.date, id: v.allenamento?.id ?? null, titolo: v.allenamento?.titolo || "Allenamento", volumeLyfta: v.allenamento?.volume ?? null, minuti: v.allenamento?.minuti ?? null, voci: [] });
      gruppi.get(chiave).voci.push(v);
    }
  }
  return [...gruppi.values()]
    .map((g) => {
      const voci = g.voci.slice().sort(ordinaPerOra).map((v) => ({ ...v, stato: stati.get(`${g.data}|${v.at}|${v.exercise}`) || null }));
      const tutte = voci.flatMap(serieDi);
      const volume = g.volumeLyfta ?? Math.round(tutte.reduce((t, s) => t + (s.peso ?? 0) * s.reps, 0));
      return { data: g.data, id: g.id, titolo: g.titolo, minuti: g.minuti, volume: volume > 0 ? volume : null, serieTot: tutte.length, records: voci.filter((v) => v.stato === "record").length, voci };
    })
    .sort((a, b) => b.data.localeCompare(a.data) || String(b.voci[0]?.at || "").localeCompare(String(a.voci[0]?.at || "")));
}

const giornoSettimana = (data) => (new Date(`${data}T12:00:00Z`).getUTCDay() + 6) % 7;   // 0 = lunedì
const sommaGiorni = (data, d) => { const x = new Date(`${data}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };

// La settimana corrente (da lunedì): per ogni giorno se ti sei allenato, se è oggi, se c'è un allenamento in programma (da Lyfta).
export function settimanaCorrente(rows, oggi, prossimoData = null) {
  const lunedi = sommaGiorni(oggi, -giornoSettimana(oggi));
  const allenati = new Set((rows || []).filter((r) => Array.isArray(r.workouts) && r.workouts.length).map((r) => r.date));
  const giorni = LETTERE.map((lettera, i) => {
    const data = sommaGiorni(lunedi, i);
    return { lettera, data, fatto: allenati.has(data), oggi: data === oggi, programmato: data === prossimoData && !allenati.has(data) };
  });
  return { giorni, fatti: giorni.filter((g) => g.fatto).length };
}

// Il riepilogo di una settimana (i giorni di settimanaCorrente) a riquadri: allenamenti, volume, tempo, serie.
export function riepilogoSettimana(schede, sett) {
  const date = new Set((sett?.giorni || []).map((g) => g.data));
  const dellaSett = (schede || []).filter((s) => date.has(s.data));
  return {
    allenamenti: dellaSett.length,
    volume: dellaSett.reduce((t, s) => t + (s.volume || 0), 0),
    minuti: dellaSett.reduce((t, s) => t + (s.minuti || 0), 0),
    serie: dellaSett.reduce((t, s) => t + s.serieTot, 0),
  };
}

// Gli esercizi più allenati (per numero di giorni), per sceglierne uno nei progressi.
export function topEsercizi(rows, max = 8) {
  const per = new Map();
  for (const r of rows || []) {
    for (const v of Array.isArray(r.workouts) ? r.workouts : []) {
      const k = String(v.exercise || "").trim().toLowerCase();
      if (!k) continue;
      if (!per.has(k)) per.set(k, { nome: String(v.exercise).trim(), giorni: new Set(), ultimo: "" });
      const e = per.get(k);
      e.giorni.add(r.date);
      if (r.date > e.ultimo) e.ultimo = r.date;
    }
  }
  return [...per.values()].sort((a, b) => b.giorni.size - a.giorni.size || b.ultimo.localeCompare(a.ultimo)).slice(0, max).map((e) => ({ nome: e.nome, volte: e.giorni.size, ultimo: e.ultimo }));
}

// I progressi di un esercizio: per ogni giorno la serie migliore, il record e il massimale stimato.
export function progressoEsercizio(rows, nome) {
  const chiave = String(nome || "").trim().toLowerCase();
  const sessioni = [];
  for (const r of (rows || []).slice().sort((a, b) => a.date.localeCompare(b.date))) {
    const voci = (Array.isArray(r.workouts) ? r.workouts : []).filter((v) => String(v.exercise || "").trim().toLowerCase() === chiave);
    if (!voci.length) continue;
    const serie = voci.flatMap(serieDi);
    sessioni.push({ data: r.date, serie: serie.length, migliore: serieMigliore(serie) });
  }
  let record = null;
  for (const s of sessioni) if (!record || (s.migliore.peso ?? 0) > (record.peso ?? 0) || ((s.migliore.peso ?? 0) === (record.peso ?? 0) && s.migliore.reps > record.reps)) record = { ...s.migliore, data: s.data };
  return { sessioni, record, rm: record ? stima1RM(record.peso, record.reps) : null };
}

// La distribuzione dei muscoli (come in "Progressi" di Lyfta): le serie fatte per gruppo muscolare negli ultimi `giorni` giorni, dal più
// allenato; `perc` è la quota sul totale. Contano solo le voci con un gruppo (quelle che arrivano da Lyfta).
export function distribuzioneMuscoli(rows, oggi, giorni = 30) {
  const da = sommaGiorni(oggi, -(giorni - 1));
  const per = new Map();
  for (const r of rows || []) {
    if (r.date < da || r.date > oggi) continue;
    for (const v of Array.isArray(r.workouts) ? r.workouts : []) {
      if (!v.gruppo) continue;
      per.set(v.gruppo, (per.get(v.gruppo) || 0) + serieDi(v).length);
    }
  }
  const totale = [...per.values()].reduce((t, x) => t + x, 0);
  return [...per.entries()].map(([gruppo, serie]) => ({ gruppo, serie, perc: totale ? Math.round((serie / totale) * 100) : 0 })).sort((a, b) => b.serie - a.serie || a.gruppo.localeCompare(b.gruppo));
}
