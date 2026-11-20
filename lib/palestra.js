// La scheda Palestra: dai giorni già registrati (health.workouts di /api/health) ricava quello che serve per
// allenarsi senza riscrivere tutto ogni volta — gli esercizi fatti di recente con l'ultima volta, il confronto
// col peso precedente, quanti giorni ti sei allenato questa settimana. Pura, niente modello.
const giorniTra = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const kg = (v) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: 1 });

export function giorniFa(data, oggi) {
  const g = giorniTra(data, oggi);
  if (g <= 0) return "oggi";
  if (g === 1) return "ieri";
  return `${g} giorni fa`;
}

// rows: i giorni di /api/health (ordine qualsiasi), ognuno con { date, workouts: [{exercise, sets, reps, weight, at}] }.
export function riassuntoPalestra(rows, oggi) {
  const giorni = (rows || [])
    .filter((r) => Array.isArray(r.workouts) && r.workouts.length)
    .map((r) => ({ date: r.date, workouts: r.workouts.slice().sort((a, b) => String(a.at || "").localeCompare(String(b.at || ""))) }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const per = new Map();
  for (const g of giorni) {
    for (const w of g.workouts.slice().reverse()) {
      const chiave = w.exercise.trim().toLowerCase();
      if (!per.has(chiave)) per.set(chiave, { nome: w.exercise.trim(), sessioni: [] });
      const e = per.get(chiave);
      // una sola voce per giorno: l'ultima di quel giorno
      if (!e.sessioni.length || e.sessioni[e.sessioni.length - 1].date !== g.date) e.sessioni.push({ date: g.date, sets: w.sets, reps: w.reps, weight: w.weight ?? null });
    }
  }
  const esercizi = [...per.values()].map((e) => ({ nome: e.nome, volte: e.sessioni.length, ultima: e.sessioni[0], precedente: e.sessioni[1] || null, storico: e.sessioni.slice().reverse() }));
  esercizi.sort((a, b) => b.ultima.date.localeCompare(a.ultima.date) || b.volte - a.volte);

  const settimana = new Set(giorni.filter((g) => giorniTra(g.date, oggi) >= 0 && giorniTra(g.date, oggi) < 7).map((g) => g.date)).size;
  const oggiVoci = giorni.find((g) => g.date === oggi)?.workouts || [];
  return { esercizi, settimana, oggi: oggiVoci };
}

// "Come l'ultima volta" / "+2,5 kg dall'ultima volta" per l'esercizio scelto.
export function confrontoPeso(esercizio) {
  if (!esercizio?.precedente) return null;
  const a = esercizio.ultima.weight, b = esercizio.precedente.weight;
  if (a == null || b == null) return null;
  const d = Math.round((a - b) * 10) / 10;
  if (d === 0) return "Stesso peso dell'ultima volta";
  return `${d > 0 ? "+" : "−"}${kg(Math.abs(d))} kg rispetto alla volta prima`;
}

export function descrizioneSerie(s) {
  return `${s.sets}×${s.reps}${s.weight != null ? ` a ${kg(s.weight)} kg` : ""}`;
}

export function fraseSettimana(settimana) {
  if (!settimana) return "Questa settimana non ti sei ancora allenato.";
  return settimana === 1 ? "Questa settimana ti sei allenato 1 giorno." : `Questa settimana ti sei allenato ${settimana} giorni.`;
}
