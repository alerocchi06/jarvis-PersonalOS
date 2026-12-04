// Avanzamento per materia (area A3, ispirata alle "Insights" di Todoist): per ogni materia del piano, quante voci sono fatte,
// quante restano (comprese quelle che non ci stanno più) e quanti giorni mancano all'esame. Pura, nessuna rete: si calcola dal
// piano già calcolato (pianoDaUniversita). Provata in tests/pianoAvanzamento.test.mjs.
//
// Una voce saltata si conta una volta sola: sul giorno saltato compare come "saltato", ma la stessa voce è già contata dove è
// finita (da fare) oppure fra quelle che non ci stanno.
export function avanzamentoPerMateria(piano, esami = {}, oggi = null) {
  if (!piano?.giorni) return [];
  const per = new Map();
  const di = (m) => { if (!per.has(m)) per.set(m, { materia: m, fatte: 0, daFare: 0, nonCiStanno: 0 }); return per.get(m); };
  for (const vs of Object.values(piano.giorni)) for (const v of vs) {
    if (v.tipo === "lezione" || v.stato === "saltato") continue;
    if (v.stato === "fatto") di(v.materia).fatte += 1;
    else di(v.materia).daFare += 1;
  }
  for (const v of piano.nonCiStanno || []) { di(v.materia).daFare += 1; di(v.materia).nonCiStanno += 1; }
  const giorni = (d) => (oggi && d ? Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000) : null);
  return [...per.values()]
    .map((x) => ({ ...x, totale: x.fatte + x.daFare, percento: x.fatte + x.daFare ? Math.round((x.fatte / (x.fatte + x.daFare)) * 100) : 0, esame: esami[x.materia] || null, giorniAllEsame: giorni(esami[x.materia]) }))
    .sort((a, b) => (a.esame || "9999").localeCompare(b.esame || "9999") || a.materia.localeCompare(b.materia));
}
