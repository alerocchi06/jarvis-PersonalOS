// Calcolo degli slot liberi in calendario («Quando sono libero?», stile Cal.com ma 100% privato):
// sottrae gli impegni occupati dalle fasce orarie della giornata senza mai rivelare i titoli degli eventi.
// Modulo puro: zero rete, zero DB.
import { getDateKey } from "./date.js";
import { isoDaRoma } from "./importaPiano.js";

export function eRichiestaDisponibilita(testo) {
  const s = String(testo || "").trim().toLowerCase();
  if (!s) return false;
  if (/^\/libero\b/.test(s)) return true;
  return /^(?:quando\s+(?:sono|sar[oò]|sei)\s+liber[oa]|che\s+(?:buchi|spazi|slot)\s+(?:ho|liberi)|(?:la\s+mia\s+)?disponibilit[aà]|slot\s+liberi)(?:\s|$|[?!.,])/.test(s);
}

// Vero solo per richieste secche (es. "quando sono libero questa settimana?"), così le domande
// più articolate (es. "quando sono libero per pranzare con Marco?") passano comunque al Pianificatore.
export function eRichiestaDisponibilitaPura(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/libero(?:\s+(?:oggi|domani|settimana))?$/.test(s)) return true;
  return /^(?:quando\s+(?:sono|sar[oò])\s+liber[oa]|che\s+(?:buchi|spazi|slot)\s+ho|(?:la\s+mia\s+)?disponibilit[aà]|slot\s+liberi)(?:\s+(?:oggi|domani|dopodomani|questa\s+settimana|nei\s+prossimi\s+giorni|in\s+settimana))?$/.test(s);
}

export function giorniRichiestiDaTesto(testo) {
  const s = String(testo || "").toLowerCase();
  if (/\b(oggi)\b/.test(s) && !/\b(domani|settimana)\b/.test(s)) return 1;
  if (/\b(domani)\b/.test(s) && !/\b(settimana)\b/.test(s)) return 2;
  if (/\b(settimana|7\s*giorni)\b/.test(s)) return 7;
  return 5;
}

function unisciIntervalli(intervalli) {
  const validi = intervalli
    .filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start)
    .sort((a, b) => a.start - b.start);
  const out = [];
  for (const cur of validi) {
    const prev = out[out.length - 1];
    if (!prev || cur.start > prev.end) out.push({ start: cur.start, end: cur.end });
    else if (cur.end > prev.end) prev.end = cur.end;
  }
  return out;
}

function arrotonda15Min(ms) {
  const step = 15 * 60_000;
  return Math.ceil(ms / step) * step;
}

function formattaOraRoma(ms, tz = "Europe/Rome") {
  return new Date(ms).toLocaleTimeString("it-IT", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
}

function etichettaGiorno(dateKey, oggiKey, tz = "Europe/Rome") {
  const d = new Date(`${dateKey}T12:00:00Z`);
  const base = d.toLocaleDateString("it-IT", { timeZone: tz, weekday: "short", day: "numeric", month: "short" });
  const cap = base.charAt(0).toUpperCase() + base.slice(1);
  if (dateKey === oggiKey) return `Oggi (${cap})`;
  const domaniKey = new Date(Date.parse(`${oggiKey}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  if (dateKey === domaniKey) return `Domani (${cap})`;
  return cap;
}

/**
 * Calcola gli spazi liberi nei prossimi `giorni` giorni.
 * Non include MAI titoli o dettagli degli impegni esistenti: solo fasce libere sicure da condividere.
 */
export function calcolaDisponibilita(events = [], {
  giorni = 5,
  oraInizio = 9,
  oraFine = 20,
  minDurataMin = 45,
  adessoMs = Date.now(),
  timeZone = "Europe/Rome",
} = {}) {
  const oggiKey = getDateKey(new Date(adessoMs));
  const minDurataMs = minDurataMin * 60_000;
  const occupati = [];

  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || ev.allDay) continue;
    const s = Date.parse(ev.start);
    if (!Number.isFinite(s)) continue;
    const eRaw = ev.end ? Date.parse(ev.end) : NaN;
    const e = Number.isFinite(eRaw) && eRaw > s ? eRaw : s + 60 * 60_000;
    occupati.push({ start: s, end: e });
  }
  const uniti = unisciIntervalli(occupati);

  const giorniOut = [];
  const startOrario = `${String(oraInizio).padStart(2, "0")}:00`;
  const endOrario = `${String(oraFine).padStart(2, "0")}:00`;

  for (let i = 0; i < Math.max(1, Math.min(14, giorni)); i++) {
    const dateKey = new Date(Date.parse(`${oggiKey}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
    const finestraInizio = Date.parse(isoDaRoma(dateKey, startOrario));
    const finestraFine = Date.parse(isoDaRoma(dateKey, endOrario));
    if (!Number.isFinite(finestraInizio) || !Number.isFinite(finestraFine) || finestraFine <= finestraInizio) continue;

    let cursore = dateKey === oggiKey ? Math.max(finestraInizio, arrotonda15Min(adessoMs)) : finestraInizio;
    if (cursore >= finestraFine) {
      giorniOut.push({ dateKey, etichetta: etichettaGiorno(dateKey, oggiKey, timeZone), fasce: [] });
      continue;
    }

    const fasce = [];
    for (const occ of uniti) {
      if (occ.end <= cursore) continue;
      if (occ.start >= finestraFine) break;
      if (occ.start > cursore) {
        const fineLibero = Math.min(occ.start, finestraFine);
        if (fineLibero - cursore >= minDurataMs) {
          fasce.push({
            start: cursore,
            end: fineLibero,
            testo: `${formattaOraRoma(cursore, timeZone)}–${formattaOraRoma(fineLibero, timeZone)}`,
          });
        }
      }
      cursore = Math.max(cursore, Math.min(occ.end, finestraFine));
    }
    if (finestraFine - cursore >= minDurataMs) {
      fasce.push({
        start: cursore,
        end: finestraFine,
        testo: `${formattaOraRoma(cursore, timeZone)}–${formattaOraRoma(finestraFine, timeZone)}`,
      });
    }

    giorniOut.push({
      dateKey,
      etichetta: etichettaGiorno(dateKey, oggiKey, timeZone),
      fasce,
    });
  }

  return giorniOut;
}

export function formattaDisponibilita(giorniLista = []) {
  const conFasce = (giorniLista || []).filter((g) => g.fasce?.length > 0);
  if (conFasce.length === 0) {
    return "📅 Non risultano spazi liberi abbastanza lunghi in questi giorni.";
  }
  const righe = ["📅 *Quando sono libero* (pronto da inoltrare, senza dettagli privati):", ""];
  for (const g of conFasce) {
    righe.push(`• *${g.etichetta}:* ${g.fasce.map((f) => f.testo).join(", ")}`);
  }
  return righe.join("\n");
}
