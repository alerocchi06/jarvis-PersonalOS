// La forza in palestra (nov 2026), ispirata a come app come Liftoff mostrano i progressi — livelli, record e muscoli
// lavorati — ma rifatta da zero e per una persona sola: niente classifica con gli altri. Pura (niente rete, niente modello):
// parte dai giorni di /api/health (health.workouts e il peso corporeo) e ricava record, livello e muscoli della settimana.
// I livelli sono INDICATIVI: rapporti fra il carico massimo stimato e il peso corporeo, tipici per un uomo adulto; non sono
// una diagnosi e cambiano con sesso, età e tecnica.
const giorniTra = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// Il massimo che solleveresti per una ripetizione sola, stimato dal carico e dalle ripetizioni (formula di Epley).
// Sopra le 12 ripetizioni la stima diventa poco affidabile: si ferma lì.
export function stima1RM(peso, rip) {
  const w = Number(peso), r = Number(rip);
  if (!(w > 0) || !(r > 0)) return null;
  const rr = Math.min(r, 12);
  return Math.round(w * (1 + rr / 30) * 10) / 10;
}

// Riconosce l'esercizio dal nome (come lo scrivi tu) e dice quale alzata principale è e quali muscoli lavora.
const REGOLE = [
  { re: /(stacco|deadlift)/, alzata: "stacco", muscoli: ["schiena", "glutei", "femorali"] },
  { re: /(hip thrust|ponte)/, alzata: null, muscoli: ["glutei"] },
  { re: /(squat|accosciata)/, alzata: "squat", muscoli: ["quadricipiti", "glutei"] },
  { re: /(leg press|pressa|affond|lunge|leg extension)/, alzata: null, muscoli: ["quadricipiti", "glutei"] },
  { re: /(leg curl|femorali)/, alzata: null, muscoli: ["femorali"] },
  { re: /(polpacc|calf)/, alzata: null, muscoli: ["polpacci"] },
  { re: /(military|overhead|lento avanti|shoulder press|alzate|spalle)/, alzata: "spalle", muscoli: ["spalle", "tricipiti"] },
  { re: /(panca|bench|croci|chest|pettorali|push.?up|piegamenti|dip)/, alzata: "panca", muscoli: ["petto", "tricipiti", "spalle"] },
  { re: /(rematore|row|pulley)/, alzata: "rematore", muscoli: ["dorsali", "bicipiti"] },
  { re: /(trazion|pull.?up|chin.?up|lat machine|pulldown|lat )/, alzata: null, muscoli: ["dorsali", "bicipiti"] },
  { re: /(curl|bicip)/, alzata: null, muscoli: ["bicipiti"] },
  { re: /(tricip|french|push.?down|pushdown)/, alzata: null, muscoli: ["tricipiti"] },
  { re: /(crunch|addom|plank|sit.?up|abs)/, alzata: null, muscoli: ["addome"] },
];
export function riconosci(nome) {
  const n = String(nome || "").toLowerCase();
  for (const r of REGOLE) if (r.re.test(n)) return { alzata: r.alzata, muscoli: r.muscoli };
  return { alzata: null, muscoli: [] };
}

// Le soglie dei livelli: rapporto fra il massimo stimato e il peso corporeo (indicative, vedi sopra).
export const LIVELLI = ["Bronzo", "Argento", "Oro", "Platino", "Titano"];
export const NOMI_ALZATE = { squat: "Squat", panca: "Panca piana", stacco: "Stacco", spalle: "Lento avanti", rematore: "Rematore" };
const SOGLIE = {
  squat: [0.75, 1.25, 1.5, 2.25, 2.75],
  panca: [0.5, 0.75, 1.25, 1.75, 2.0],
  stacco: [1.0, 1.5, 2.0, 2.5, 3.0],
  spalle: [0.35, 0.55, 0.8, 1.1, 1.4],
  rematore: [0.5, 0.75, 1.0, 1.5, 1.75],
};

// Livello di un'alzata: indice 0..4 (Bronzo..Titano), -1 se sotto la prima soglia, più quanto manca al prossimo.
export function livello(alzata, max1rm, pesoCorporeo) {
  const s = SOGLIE[alzata];
  const bw = Number(pesoCorporeo);
  if (!s || !(max1rm > 0) || !(bw > 0)) return null;
  const rapporto = max1rm / bw;
  let i = -1;
  while (i + 1 < s.length && rapporto >= s[i + 1]) i++;
  const prossimo = i + 1 < s.length ? { nome: LIVELLI[i + 1], kg: Math.ceil(s[i + 1] * bw * 2) / 2 } : null;
  return { indice: i, nome: i >= 0 ? LIVELLI[i] : "Si parte", rapporto: Math.round(rapporto * 100) / 100, prossimo };
}

// rows: i giorni di /api/health ({ date, weight, workouts: [{exercise, sets, reps, weight, at}] }).
export function analisiForza(rows, oggi) {
  const giorni = (rows || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const pesoCorporeo = [...giorni].reverse().find((g) => Number(g.weight) > 0)?.weight ?? null;

  const per = new Map();
  for (const g of giorni) {
    for (const w of g.workouts || []) {
      const m = stima1RM(w.weight, w.reps);
      const chiave = String(w.exercise || "").trim().toLowerCase();
      if (!chiave) continue;
      if (!per.has(chiave)) per.set(chiave, { nome: String(w.exercise).trim(), storico: [] });
      per.get(chiave).storico.push({ date: g.date, max: m, peso: w.weight ?? null, sets: w.sets, reps: w.reps });
    }
  }

  const record = [];
  for (const e of per.values()) {
    const conMax = e.storico.filter((s) => s.max != null);
    if (!conMax.length) continue;
    const migliore = conMax.reduce((a, b) => (b.max > a.max ? b : a));
    const ultimo = conMax[conMax.length - 1];
    const prima = conMax.slice(0, -1).reduce((m, s) => Math.max(m, s.max), 0);
    record.push({ nome: e.nome, max: migliore.max, data: migliore.date, nuovo: conMax.length > 1 && ultimo.max > prima && giorniTra(ultimo.date, oggi) <= 7, ...riconosci(e.nome) });
  }
  record.sort((a, b) => b.data.localeCompare(a.data) || b.max - a.max);

  // Le alzate principali: il massimo di tutte le volte che le hai fatte, col loro livello.
  const alzate = [];
  for (const k of Object.keys(SOGLIE)) {
    const migliori = record.filter((r) => r.alzata === k);
    if (!migliori.length) continue;
    const max = Math.max(...migliori.map((r) => r.max));
    alzate.push({ chiave: k, nome: NOMI_ALZATE[k], max, livello: livello(k, max, pesoCorporeo) });
  }

  // Muscoli lavorati negli ultimi 7 giorni: le serie che hai fatto, per gruppo.
  const muscoli = new Map();
  for (const g of giorni) {
    const d = giorniTra(g.date, oggi);
    if (d < 0 || d >= 7) continue;
    for (const w of g.workouts || []) for (const m of riconosci(w.exercise).muscoli) muscoli.set(m, (muscoli.get(m) || 0) + (Number(w.sets) || 0));
  }
  const settimana = [...muscoli.entries()].map(([nome, serie]) => ({ nome, serie })).sort((a, b) => b.serie - a.serie);

  const livelli = alzate.map((a) => a.livello?.indice).filter((i) => i != null);
  const medio = livelli.length ? Math.round(livelli.reduce((s, i) => s + i, 0) / livelli.length) : null;
  return { pesoCorporeo, record, alzate, settimana, livelloGenerale: medio == null ? null : medio >= 0 ? LIVELLI[medio] : "Si parte" };
}
