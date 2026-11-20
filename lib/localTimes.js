// Gli strumenti degli agenti restituiscono spesso orari in UTC ("...T17:00:00Z").
// Un modello — soprattutto uno gratuito — li scrive così come sono, un'ora o
// due sbagliati. Qui ogni istante ISO trovato in un oggetto riceve accanto un
// campo gemello "<chiave>_locale" già nell'ora di Roma. I dati originali non
// si toccano: si aggiunge soltanto.
import { formatLocal } from "./date.js";

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

// Alcune fonti (la F1) danno data e ora in due campi: { date: "2026-11-08", time: "17:00:00Z" }.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const TIME_WITH_ZONE = /^\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:?\d{2})$/;

export function withLocalTimes(value) {
  if (Array.isArray(value)) return value.map(withLocalTimes);
  if (value && typeof value === "object") {
    const out = {};
    if (typeof value.date === "string" && DATE_ONLY.test(value.date) && typeof value.time === "string" && TIME_WITH_ZONE.test(value.time) && !("inizio_locale" in value)) {
      const local = formatLocal(`${value.date}T${value.time}`);
      if (local) out.inizio_locale = local;
    }
    for (const [k, v] of Object.entries(value)) {
      out[k] = withLocalTimes(v);
      if (typeof v === "string" && ISO_INSTANT.test(v) && !(`${k}_locale` in value)) {
        const local = formatLocal(v);
        if (local) out[`${k}_locale`] = local;
      }
    }
    return out;
  }
  return value;
}
