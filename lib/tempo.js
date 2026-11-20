// Due piccoli formattatori di tempo per le schede (prima erano copiati in HomeRiquadri e in JarvisSide): l'ora di un istante e
// "quanto manca" a un impegno. Solo per il lato client (usano la data del telefono e formatLocal).
import { formatLocal, getDateKey, getTodayKey } from "./date.js";

// "09:30" da un istante ISO (l'ultima parte di "lun 9 nov, 09:30")
export const soloOra = (iso) => (formatLocal(iso) || "").split(", ").pop();

// "adesso", "tra 20 min", "tra 3 h" (stesso giorno), "domani", "tra 3 giorni" (giorni di calendario, non ore arrotondate).
// `adesso` e `oggi` si possono passare (nei test); di solito sono l'istante e la data di oggi dell'app.
export function fra(iso, { adesso = Date.now(), oggi = getTodayKey() } = {}) {
  const quando = new Date(iso).getTime();
  const min = Math.round((quando - adesso) / 60000);
  if (min <= 0) return "adesso";
  const giorni = Math.round((Date.parse(`${getDateKey(new Date(quando))}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000);
  if (giorni >= 2) return `tra ${giorni} giorni`;
  if (giorni === 1) return "domani";
  if (min < 60) return `tra ${min} min`;
  return `tra ${Math.round(min / 60)} h`;
}
