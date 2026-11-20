// La risposta del modello al "questa email è un biglietto?" (lib/ticketExtraction.js), controllata in un posto solo e senza rete,
// così vale uguale per l'AI gratuita e per Anthropic. Tre esiti:
//   { ok: true, evento: {...} }   → è un biglietto con nome e data validi
//   { ok: true, evento: null }    → il modello ha risposto bene: NON è un biglietto (niente ripiego, è una risposta valida)
//   { ok: false }                 → risposta illeggibile o incoerente: chi chiama ripiega sul modello più forte

function estraiJson(raw) {
  const s = String(raw || "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

export function leggiRispostaBiglietto(testo) {
  const p = estraiJson(testo);
  if (!p || typeof p !== "object" || typeof p.isTicket !== "boolean") return { ok: false };
  if (p.isTicket === false) return { ok: true, evento: null };
  const eventDate = typeof p.eventDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.eventDate) ? p.eventDate : null;
  const eventName = typeof p.eventName === "string" && p.eventName.trim() ? p.eventName.trim() : null;
  if (!eventDate || !eventName) return { ok: false };   // dice "è un biglietto" ma senza nome o data: non ci si fida, si riprova col modello forte
  return {
    ok: true,
    evento: {
      eventName,
      eventDate,
      eventTime: typeof p.eventTime === "string" && /^\d{2}:\d{2}$/.test(p.eventTime) ? p.eventTime : null,
      venue: typeof p.venue === "string" && p.venue.trim() ? p.venue.trim() : null,
    },
  };
}
