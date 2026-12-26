// Riepilogo esami in arrivo a 0 token (conto alla rovescia + aula/orario).
// Modulo puro: zero rete, zero DB.
import { getDateKey } from "./date.js";

export function eRichiestaEsami(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/esami$/.test(s)) return true;
  return /^(?:prossimi\s+esami|quando\s+ho\s+(?:gli\s+)?esami|conto\s+alla\s+rovescia\s+esami|elenco\s+esami|che\s+esami\s+ho)$/.test(s);
}

function diffGiorni(daKey, aKey) {
  const a = Date.parse(`${daKey}T12:00:00Z`);
  const b = Date.parse(`${aKey}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

export function preparaProssimiEsami(exams = [], { oggiKey = getDateKey(new Date()), timeZone = "Europe/Rome" } = {}) {
  const out = [];
  for (const ex of Array.isArray(exams) ? exams : []) {
    if (!ex || !ex.date || !/^\d{4}-\d{2}-\d{2}$/.test(ex.date)) continue;
    const giorni = diffGiorni(oggiKey, ex.date);
    if (giorni == null || giorni < 0) continue;
    const dataLabel = new Date(`${ex.date}T12:00:00Z`).toLocaleDateString("it-IT", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    out.push({
      id: ex.id || `${ex.subject}-${ex.date}`,
      materia: String(ex.subject || "Esame").trim(),
      data: ex.date,
      dataLabel: dataLabel.charAt(0).toUpperCase() + dataLabel.slice(1),
      ora: ex.time ? String(ex.time).trim() : "",
      luogo: ex.location ? String(ex.location).trim() : "",
      giorni,
    });
  }
  return out.sort((a, b) => a.giorni - b.giorni || a.ora.localeCompare(b.ora));
}

export function formattaEsami(lista = []) {
  if (!lista.length) return "🎓 Nessun esame futuro in programma.";
  const righe = ["🎓 *Prossimi esami*", ""];
  for (const ex of lista.slice(0, 8)) {
    const quando = ex.giorni === 0 ? "OGGI" : ex.giorni === 1 ? "domani" : `tra ${ex.giorni} giorni`;
    const extra = [ex.dataLabel, ex.ora, ex.luogo].filter(Boolean).join(" · ");
    righe.push(`• *${ex.materia}* — ${quando}${extra ? `\n  ${extra}` : ""}`);
  }
  return righe.join("\n");
}
