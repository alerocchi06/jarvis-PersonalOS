// "Di solito a quest'ora" (10 nov 2026, dalla ricerca sulle app di cibo più veloci: i pasti ripetuti vanno proposti in base al
// momento, e rimetterli deve costare un tocco). Dai pasti degli ultimi giorni: quelli che mangi spesso in quella fascia, con le
// calorie già stimate l'ultima volta — niente modello, niente attesa. Pura: l'ora di un pasto la dà chi chiama (`oraDi`).

// La fascia di un'ora (0–23): le stesse della lista dei pasti (colazione, pranzo, spuntino, cena).
export function fasciaDiOra(ora) {
  const h = Number(ora);
  if (h >= 5 && h < 11) return "colazione";
  if (h >= 11 && h < 15) return "pranzo";
  if (h >= 15 && h < 19) return "spuntino";
  return "cena";
}

const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

// rows: i giorni di /api/health ({ date, meals: [{ name, calories, protein, carbs, fat, time }] }); oggi: "AAAA-MM-GG" (escluso: i
// pasti di oggi non sono "abitudini"); gia: i nomi già registrati oggi (non si riproporgono); minVolte: quante volte per contare.
export function pastiFrequenti(rows, fascia, { oggi, oraDi, gia = [], max = 3, minVolte = 2 } = {}) {
  const esclusi = new Set(gia.map(norm));
  const per = new Map();
  for (const row of rows || []) {
    if (!row || row.date === oggi) continue;
    for (const m of row.meals || []) {
      const nome = String(m?.name || "").trim();
      // servono calorie E macro: il tocco registra con questi numeri, senza il modello (con una macro mancante il server stimerebbe di nuovo)
      if (!nome || ![m.calories, m.protein, m.carbs, m.fat].every(Number.isFinite)) continue;
      const ora = oraDi(m.time);
      if (Number.isNaN(ora) || fasciaDiOra(ora) !== fascia) continue; // orario non leggibile: non è "di solito a quest'ora"
      const k = norm(nome);
      if (esclusi.has(k)) continue;
      const v = per.get(k) || { name: nome, volte: 0, ultima: "", calories: 0, protein: null, carbs: null, fat: null };
      v.volte += 1;
      // la più recente per DATA e ora (5 dic 2026: confrontava solo l'ora, e un pasto di giorni fa alle 13:30 batteva quello di ieri alle 12:45)
      const quando = `${row.date || ""} ${String(m.time || "")}`;
      if (quando >= v.ultima) { v.ultima = quando; v.name = nome; v.calories = m.calories; v.protein = m.protein ?? null; v.carbs = m.carbs ?? null; v.fat = m.fat ?? null; }
      per.set(k, v);
    }
  }
  return [...per.values()]
    .filter((v) => v.volte >= minVolte)
    .sort((a, b) => b.volte - a.volte || b.ultima.localeCompare(a.ultima))
    .slice(0, max)
    .map(({ name, calories, protein, carbs, fat, volte }) => ({ name, calories, protein, carbs, fat, volte }));
}
