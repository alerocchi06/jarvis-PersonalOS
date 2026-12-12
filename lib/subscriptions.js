import { getTodayKey } from "./date.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const PERIODS = [
  { label: "settimanale", days: 7, tolerance: 2, monthlyFactor: 30 / 7 },
  { label: "mensile", days: 30, tolerance: 6, monthlyFactor: 1 },
  { label: "annuale", days: 365, tolerance: 20, monthlyFactor: 1 / 12 },
];

function normalize(description) {
  return description.trim().toLowerCase();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// Aggiunge N mesi a una data ISO (AAAA-MM-GG o AAAA-MM-GGTHH:MM:SS...),
// restando nell'ultimo giorno del mese se il giorno non esiste
// (es. 31 gen + 1 mese = 28/29 feb, non 3 mar).
function addMonths(iso, months) {
  const base = iso.slice(0, 10); // AAAA-MM-GG
  const [y, m, d] = base.split("-").map(Number);
  const targetMonth = m - 1 + months;
  const targetYear = Math.floor(targetMonth / 12) + y;
  const targetMonthNorm = targetMonth % 12;
  // Ultimo giorno del mese destinazione
  const lastDay = new Date(Date.UTC(targetYear, targetMonthNorm + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${targetYear}-${pad2(targetMonthNorm + 1)}-${pad2(day)}`;
}

// Aggiunge N anni a una data ISO, gestendo 29 feb negli anni bisestili
function addYears(iso, years) {
  const base = iso.slice(0, 10);
  const [y, m, d] = base.split("-").map(Number);
  const targetYear = y + years;
  // Se 29 feb e l'anno destinazione non è bisestile -> 28 feb
  if (m === 2 && d === 29) {
    const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
    if (!isLeap) {
      return `${targetYear}-02-28`;
    }
  }
  return `${targetYear}-${pad2(m)}-${pad2(d)}`;
}

// Aggiunge N settimane a una data ISO
function addWeeks(iso, weeks) {
  const base = iso.slice(0, 10);
  const [y, m, d] = base.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

// Differenza in giorni di calendario tra due date AAAA-MM-GG (a - da)
function daysBetween(da, a) {
  return Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / DAY_MS);
}

// Calcola la prossima data di addebito >= oggiEffettivo, partendo sempre
// dalla data originale per non accumulare errori sui fine mese (es. 31 -> 28).
function calcolaNextDate(lastDate, periodLabel, oggiEffettivo) {
  let nextDate;
  if (gteDate(lastDate, oggiEffettivo)) {
    nextDate = lastDate;
  } else if (periodLabel === "settimanale") {
    nextDate = addWeeks(lastDate, 1);
  } else if (periodLabel === "mensile") {
    nextDate = addMonths(lastDate, 1);
  } else {
    nextDate = addYears(lastDate, 1);
  }

  // Tetto di sicurezza: max 1000 cicli (copre ~27 anni mensili, ~19 anni settimanali)
  let ciclo = 1;
  const MAX_CICLI = 1000;
  while (!gteDate(nextDate, oggiEffettivo) && ciclo < MAX_CICLI) {
    ciclo++;
    if (periodLabel === "settimanale") nextDate = addWeeks(lastDate, ciclo);
    else if (periodLabel === "mensile") nextDate = addMonths(lastDate, ciclo);
    else nextDate = addYears(lastDate, ciclo);
  }
  return nextDate;
}

// Confronta due date AAAA-MM-GG (stringhe): true se a >= b
// Se b è undefined/null, restituisce true (nessun confronto = futuro)
function gteDate(a, b) {
  if (!b) return true;
  return a >= b; // lessicale funziona per AAAA-MM-GG
}

// Pattern puramente algoritmico su data + importo, nessuna chiamata al
// modello — può girare al caricamento della pagina (Parte "nessuna
// chiamata al modello al caricamento", non si applica qui perché non è
// un modello). Una spesa ricorre come abbonamento se la stessa
// descrizione si ripete con importo quasi identico a intervalli quasi
// regolari (settimana, mese o anno).
//
// `oggi` è la data odierna nel fuso dell'utente (formato AAAA-MM-GG),
// passata da chi chiama (es. getTodayKey() in server, data fissa nei test).
// Se omessa o non valida, usa getTodayKey() come fallback (vero oggi nel fuso utente).
export function detectSubscriptions(expenses, oggi) {
  // Valida oggi: deve essere stringa AAAA-MM-GG
  const oggiValido = oggi && typeof oggi === "string" && /^\d{4}-\d{2}-\d{2}$/.test(oggi);
  // Fallback: vero oggi nel fuso dell'utente (Europe/Rome di default)
  const oggiEffettivo = oggiValido ? oggi : getTodayKey();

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

    const amounts = sorted.map((e) => Number(e.amount));
    const avgAmount = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const maxDelta = Math.max(...amounts.map((a) => Math.abs(a - avgAmount)));
    if (avgAmount === 0 || maxDelta / avgAmount > 0.1) continue;

    const gaps = [];
    for (let i = 1; i < sorted.length; i++) {
      const days = (new Date(sorted[i].createdAt) - new Date(sorted[i - 1].createdAt)) / DAY_MS;
      gaps.push(days);
    }
    const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;

    const period = PERIODS.find((p) => Math.abs(avgGap - p.days) <= p.tolerance && gaps.every((g) => Math.abs(g - p.days) <= p.tolerance * 2));
    if (!period) continue;

    // Calcola la prossima data di addebito
    const lastDate = sorted[sorted.length - 1].createdAt.slice(0, 10); // AAAA-MM-GG
    const nextDate = calcolaNextDate(lastDate, period.label, oggiEffettivo);

    results.push({
      description: sorted[sorted.length - 1].description,
      amount: Math.round(avgAmount * 100) / 100,
      period: period.label,
      occurrences: sorted.length,
      lastDate: sorted[sorted.length - 1].createdAt,
      nextDate,
      monthlyEquivalent: Math.round(avgAmount * period.monthlyFactor * 100) / 100,
    });
  }

  results.sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
  const totalMonthly = Math.round(results.reduce((s, r) => s + r.monthlyEquivalent, 0) * 100) / 100;
  return { subscriptions: results, totalMonthly };
}

/**
 * Rileva cambi di prezzo recenti negli abbonamenti ancora attivi.
 * Confronta gli ultimi addebiti (anche il primo col nuovo prezzo) con la
 * serie coerente subito precedente (almeno 2 rate).
 * `maxAgeDays` (default 25): segnala solo cambi avvenuti di recente, così
 * un aumento vecchio non continua a generare avvisi ogni mese.
 */
export function detectPriceChanges(expenses, oggi, { maxAgeDays = 25 } = {}) {
  if (!Array.isArray(expenses) || !expenses.length) return [];

  const oggiValido = oggi && typeof oggi === "string" && /^\d{4}-\d{2}-\d{2}$/.test(oggi);
  const oggiEffettivo = oggiValido ? oggi : getTodayKey();

  const groups = new Map();
  for (const e of expenses) {
    if (!e || e.amount == null || !e.description || typeof e.createdAt !== "string") continue;
    if (!/^\d{4}-\d{2}-\d{2}/.test(e.createdAt) || Number.isNaN(Date.parse(e.createdAt))) continue;
    const key = normalize(e.description);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }

  const changes = [];
  for (const [, items] of groups) {
    if (items.length < 3) continue; // almeno 2 rate storiche + 1 col nuovo prezzo
    const sorted = items.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    // Verifica prima che gli intervalli siano regolari (è un abbonamento)
    const allGaps = [];
    for (let i = 1; i < sorted.length; i++) {
      const days = (new Date(sorted[i].createdAt) - new Date(sorted[i - 1].createdAt)) / DAY_MS;
      allGaps.push(days);
    }
    const avgGap = allGaps.reduce((s, g) => s + g, 0) / allGaps.length;
    const period = PERIODS.find((p) => Math.abs(avgGap - p.days) <= p.tolerance && allGaps.every((g) => Math.abs(g - p.days) <= p.tolerance * 2));
    if (!period) continue;

    // Ignora abbonamenti ormai inattivi/disdetti (ultimo addebito troppo lontano nel passato)
    const lastDate = sorted[sorted.length - 1].createdAt.slice(0, 10);
    if (daysBetween(lastDate, oggiEffettivo) > period.days + period.tolerance * 2) continue;

    const amounts = sorted.map((e) => Number(e.amount));
    if (amounts.some((a) => !Number.isFinite(a) || a <= 0)) continue;
    const dates = sorted.map((e) => e.createdAt.slice(0, 10));

    // Scorre dal cambio più RECENTE al più vecchio (almeno 1 rata nuova, almeno 2 storiche)
    for (let split = amounts.length - 1; split >= 2; split--) {
      const recent = amounts.slice(split);
      const avgRecent = recent.reduce((s, a) => s + a, 0) / recent.length;
      if (avgRecent <= 0) continue;
      const varRecent = Math.max(...recent.map((a) => Math.abs(a - avgRecent)));
      if (varRecent / avgRecent > 0.05) continue;

      // Raccoglie la serie coerente subito precedente allo split (gestisce anche più aumenti nel tempo)
      const ref = amounts[split - 1];
      const baseline = [ref];
      for (let j = split - 2; j >= 0; j--) {
        if (Math.abs(amounts[j] - ref) / ref <= 0.05) baseline.push(amounts[j]);
        else break;
      }
      if (baseline.length < 2) continue;

      const avgBaseline = baseline.reduce((s, a) => s + a, 0) / baseline.length;
      const varBaseline = Math.max(...baseline.map((a) => Math.abs(a - avgBaseline)));
      if (avgBaseline <= 0 || varBaseline / avgBaseline > 0.05) continue;

      const changePercent = Math.abs(avgRecent - avgBaseline) / avgBaseline;
      if (changePercent < 0.08) continue; // cambio significativo >= 8%

      // Il cambio più recente è troppo vecchio (o troppo nel futuro): inutile segnalare
      const changeDate = dates[split];
      if (maxAgeDays != null) {
        const age = daysBetween(changeDate, oggiEffettivo);
        if (age < -1 || age > maxAgeDays) break;
      }

      const nextDate = calcolaNextDate(lastDate, period.label, oggiEffettivo);
      changes.push({
        description: sorted[sorted.length - 1].description,
        oldAmount: Math.round(avgBaseline * 100) / 100,
        newAmount: Math.round(avgRecent * 100) / 100,
        changeDate,
        changePercent: Math.round(changePercent * 10000) / 100, // es. 12.5
        direction: avgRecent > avgBaseline ? "aumento" : "diminuzione",
        period: period.label,
        nextDate,
      });
      break; // solo il cambio più recente per questo abbonamento
    }
  }

  return changes;
}

// Esporta le funzioni ausiliarie per i test
export { addMonths, addYears, addWeeks, gteDate };