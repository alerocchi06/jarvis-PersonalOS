const DAY_MS = 24 * 60 * 60 * 1000;

const PERIODS = [
  { label: "settimanale", days: 7, tolerance: 2, monthlyFactor: 30 / 7 },
  { label: "mensile", days: 30, tolerance: 6, monthlyFactor: 1 },
  { label: "annuale", days: 365, tolerance: 20, monthlyFactor: 1 / 12 },
];

function normalize(description) {
  return description.trim().toLowerCase();
}

// Pattern puramente algoritmico su data + importo, nessuna chiamata al
// modello — può girare al caricamento della pagina (Parte "nessuna
// chiamata al modello al caricamento", non si applica qui perché non è
// un modello). Una spesa ricorre come abbonamento se la stessa
// descrizione si ripete con importo quasi identico a intervalli quasi
// regolari (settimana, mese o anno).
export function detectSubscriptions(expenses) {
  const groups = new Map();
  for (const e of expenses) {
    if (e.amount == null || !e.description) continue;
    const key = normalize(e.description);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }

  const results = [];
  for (const [key, items] of groups) {
    if (items.length < 2) continue;
    const sorted = items.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const amounts = sorted.map((e) => Number(e.amount));   // dal database può arrivare come testo
    const avgAmount = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const maxDelta = Math.max(...amounts.map((a) => Math.abs(a - avgAmount)));
    if (avgAmount === 0 || maxDelta / avgAmount > 0.1) continue;

    const gaps = [];
    for (let i = 1; i < sorted.length; i++) {
      const days = (new Date(sorted[i].createdAt) - new Date(sorted[i - 1].createdAt)) / DAY_MS;
      gaps.push(days);
    }
    const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;

    // ogni intervallo deve somigliare al periodo, non solo la media (5 dic 2026: spese a 1 e 59 giorni di distanza facevano "media 30" = mensile)
    const period = PERIODS.find((p) => Math.abs(avgGap - p.days) <= p.tolerance && gaps.every((g) => Math.abs(g - p.days) <= p.tolerance * 2));
    if (!period) continue;

    results.push({
      description: sorted[sorted.length - 1].description,
      amount: Math.round(avgAmount * 100) / 100,
      period: period.label,
      occurrences: sorted.length,
      lastDate: sorted[sorted.length - 1].createdAt,
      monthlyEquivalent: Math.round(avgAmount * period.monthlyFactor * 100) / 100,
    });
  }

  results.sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
  const totalMonthly = Math.round(results.reduce((s, r) => s + r.monthlyEquivalent, 0) * 100) / 100;
  return { subscriptions: results, totalMonthly };
}
