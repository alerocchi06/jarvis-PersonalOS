// La settimana del Cibo a colpo d'occhio (10 nov 2026): gli ultimi 7 giorni COMPLETI (oggi è escluso: è a metà e falserebbe la media),
// con le calorie di ciascuno, la media e quanti giorni sono stati dentro l'obiettivo. Un giorno senza pasti registrati non conta
// (non hai registrato, non è che non hai mangiato). Pura: le righe sono quelle di /api/health ({ date, calories, mealsCount }).
const TOLLERANZA = 1.05;   // fino al 5% sopra l'obiettivo vale ancora "dentro"

function giornoPrima(dateKey, n) {
  const [y, m, d] = String(dateKey).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n, 12)).toISOString().slice(0, 10);
}

export function settimanaCibo(rows, oggi, obiettivo = 0) {
  const perData = new Map((rows || []).map((r) => [r.date, r]));
  const giorni = [];
  for (let i = 7; i >= 1; i--) {
    const date = giornoPrima(oggi, i);
    const r = perData.get(date);
    const kcal = r && (r.mealsCount || 0) > 0 && Number.isFinite(r.calories) ? Math.round(r.calories) : null;
    giorni.push({ date, kcal });
  }
  const conDati = giorni.filter((g) => g.kcal != null && g.kcal > 0);
  const media = conDati.length ? Math.round(conDati.reduce((s, g) => s + g.kcal, 0) / conDati.length) : null;
  const dentro = obiettivo > 0 ? conDati.filter((g) => g.kcal <= obiettivo * TOLLERANZA).length : null;
  return { giorni, media, conDati: conDati.length, dentro, obiettivo: obiettivo > 0 ? obiettivo : null, max: Math.max(obiettivo || 0, ...conDati.map((g) => g.kcal), 1) };
}

// La frase sotto il grafico, in parole semplici. Senza almeno 2 giorni con dati non c'è niente da dire.
export function fraseSettimana(s) {
  if (!s || s.conDati < 2) return null;
  const media = `Media ${s.media.toLocaleString("it-IT")} kcal al giorno`;
  if (s.dentro == null) return `${media}.`;
  return `${media} · ${s.dentro} ${s.dentro === 1 ? "giorno" : "giorni"} su ${s.conDati} dentro l'obiettivo.`;
}
