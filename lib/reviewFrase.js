// La frase grande in cima alla schermata Review, scritta da codice (nessuna AI): la direzione della settimana (task chiusi,
// spese) rispetto alla precedente e, se ci sono, quanto è recente l'ultima nota. I numeri veri stanno nella scheda della
// settimana, qui non si ripetono. Pura.
const DAY_MS = 86400000;

function dellaSettimana(week) {
  const c = week?.current, p = week?.previous;
  if (!c || !p) return null;
  const parti = [];
  if (c.tasksDone > p.tasksDone) parti.push("Hai chiuso più task della settimana scorsa");
  else if (c.tasksDone < p.tasksDone) parti.push("Hai chiuso meno task della settimana scorsa");
  else parti.push("Task chiusi come la settimana scorsa");
  if (c.spent != null && p.spent != null && Math.round(c.spent) !== Math.round(p.spent)) parti.push(c.spent > p.spent ? "hai speso di più" : "hai speso di meno");
  return parti.join(" e ") + ".";
}

// note: [{ createdAt }]; oggi: "YYYY-MM-DD" (getTodayKey); week: { current, previous } da /api/review/week (o null).
export function fraseReview(note = [], oggi, week = null) {
  const parti = [];
  const sett = dellaSettimana(week);
  if (sett) parti.push(sett);
  if (note.length) {
    const ultima = note.map((n) => String(n.createdAt).slice(0, 10)).sort().pop();
    const giorni = Math.round((Date.parse(`${oggi}T12:00:00Z`) - Date.parse(`${ultima}T12:00:00Z`)) / DAY_MS);
    const quando = giorni <= 0 ? "di oggi" : giorni === 1 ? "di ieri" : `di ${giorni} giorni fa`;
    parti.push(`${note.length === 1 ? "Hai 1 nota o idea salvata" : `Hai ${note.length} note e idee salvate`}. L'ultima è ${quando}.`);
  } else if (!sett) parti.push("Non hai ancora note o idee salvate.");
  return parti.join(" ");
}
