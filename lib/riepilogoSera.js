// Riepilogo veloce della giornata (/sera) a 0 token: task chiusi, calorie, spese di oggi e primo impegno di domani.
// Modulo puro: zero rete, zero DB.
import { getDateKey } from "./date.js";

export function eRichiestaSera(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/sera$/.test(s)) return true;
  return /^(?:com['’]?[eè]\s+andata\s+oggi|riepilogo\s+(?:di\s+oggi|della\s+giornata|serale)|chiudi\s+(?:la\s+)?giornata)$/.test(s);
}

export function componiRiepilogoSera({
  oggiKey = getDateKey(new Date()),
  tasks = [],
  dailyLog = null,
  expenses = [],
  events = [],
  calorieGoal = null,
  timeZone = "Europe/Rome",
} = {}) {
  const domaniKey = new Date(Date.parse(`${oggiKey}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

  const fattiOggi = (tasks || []).filter((t) => t?.completedAt && getDateKey(new Date(t.completedAt)) === oggiKey).length;
  const apertiOggi = (tasks || []).filter((t) => !t?.completedAt && (t?.fascia === "oggi" || t?.fascia === "in-ritardo")).length;

  const meals = Array.isArray(dailyLog?.meals) ? dailyLog.meals : [];
  const kcal = Math.round(meals.reduce((s, m) => s + (Number(m?.calories) || 0), 0));

  let spesoOggi = 0;
  for (const e of expenses || []) {
    if (!e || e.kind === "entrata" || e.amount == null) continue;
    const dk = e.date || (e.createdAt ? getDateKey(new Date(e.createdAt)) : "");
    if (dk === oggiKey) spesoOggi += Math.abs(Number(e.amount) || 0);
  }
  spesoOggi = Math.round(spesoOggi * 100) / 100;

  const domaniEventi = (events || [])
    .filter((ev) => ev?.start && getDateKey(new Date(ev.start)) === domaniKey)
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const primoDomani = domaniEventi[0] || null;
  const oraPrimo = primoDomani
    ? (primoDomani.allDay
      ? "tutto il giorno"
      : new Date(primoDomani.start).toLocaleTimeString("it-IT", { timeZone, hour: "2-digit", minute: "2-digit" }))
    : null;

  const righe = ["🌙 *Riepilogo di oggi*", ""];
  righe.push(`✅ Task chiusi oggi: *${fattiOggi}*${apertiOggi ? ` (ne restano ${apertiOggi})` : " · tutto fatto!"}`);
  if (meals.length > 0) {
    righe.push(`🍽️ Pasti segnati: ${meals.length} · *${kcal} kcal*${calorieGoal ? ` / ${calorieGoal}` : ""}`);
  }
  if (spesoOggi > 0) {
    righe.push(`💶 Speso oggi: *${spesoOggi.toLocaleString("it-IT", { maximumFractionDigits: 2 })} €*`);
  }
  if (primoDomani) {
    righe.push("", `📅 Primo impegno di domani: *${oraPrimo}* — ${primoDomani.title}`);
  } else {
    righe.push("", "📅 Domani: nessun impegno in calendario.");
  }

  return righe.join("\n");
}
