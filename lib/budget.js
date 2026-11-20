// I budget per categoria nella scheda "Spese del mese" di Soldi: per ogni categoria con un tetto mensile, quanto hai già
// speso, quanto resta e in che stato sei (nei limiti / vicino al tetto / sforato). Pura: niente rete, niente orologio.
// I tetti si impostano dal pannello "Budget e confronto per categoria" della scheda Spese (profile.expenseBudgets).

const SOGLIA_ATTENZIONE = 0.8;

// categorie: [{ category, total }] del mese (dalla più cara); budgets: { "🍽 Fuori casa": 120, ... }.
// Ritorna { conBudget, senza }: conBudget ordinato dal più vicino al tetto (o sforato) al meno; senza = le altre, come arrivano.
export function righeBudget(categorie = [], budgets = {}) {
  const speso = new Map(categorie.map((c) => [c.category, Number(c.total) || 0]));
  const conBudget = [];
  for (const [categoria, tetto] of Object.entries(budgets || {})) {
    const budget = Number(tetto);
    if (!Number.isFinite(budget) || budget <= 0) continue;
    const s = speso.get(categoria) || 0;
    const perc = s / budget;
    conBudget.push({
      categoria,
      speso: s,
      budget,
      perc,
      resta: Math.round((budget - s) * 100) / 100,
      stato: perc > 1 ? "sforato" : perc >= SOGLIA_ATTENZIONE ? "attenzione" : "ok",
    });
  }
  conBudget.sort((a, b) => b.perc - a.perc);
  const conTetto = new Set(conBudget.map((r) => r.categoria));
  const senza = categorie.filter((c) => !conTetto.has(c.category));
  return { conBudget, senza };
}

// "resta € 30" / "sforato di € 12" — per il testo accanto alla barra.
export function testoBudget(riga, formato = (v) => `€ ${Math.round(v)}`) {
  return riga.resta >= 0 ? `resta ${formato(riga.resta)}` : `sforato di ${formato(Math.abs(riga.resta))}`;
}
