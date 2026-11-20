// Solo la struttura generica del piano alimentare — non i contenuti di
// nessuna dieta specifica. La dieta vera (target, pasti, sostituzioni...)
// vive in profile.dietPlan (Supabase, per persona: Jarvis e Profilo2 hanno
// ciascuno la propria), caricata con una foto della scheda del
// nutrizionista (vedi app/api/health/diet-scan e CardSalute). Qui restano
// solo le etichette e le chiavi che qualunque dieta usa allo stesso modo.

export const WEEKDAY_KEYS = ["domenica", "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato"];

export const WEEKDAY_LABELS = {
  domenica: "Domenica",
  lunedi: "Lunedì",
  martedi: "Martedì",
  mercoledi: "Mercoledì",
  giovedi: "Giovedì",
  venerdi: "Venerdì",
  sabato: "Sabato",
};

// dateKey è "AAAA-MM-GG" (da getTodayKey(), mai new Date() diretto — vedi
// lib/date.js). Il mezzogiorno UTC evita che un fuso vicino alla
// mezzanotte faccia scivolare il giorno della settimana su quello sbagliato.
export function weekdayKeyFromDateKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return WEEKDAY_KEYS[dow];
}

// Quando ci si allena, giorno per giorno — deciso di settimana in
// settimana (profile.gymSchedule, vedi CardSalute), non fisso come il
// resto della scheda. La variante "salata"/"sostanziosa" è il pasto
// PRE-allenamento: colazione salata se ci si allena la mattina, spuntino
// sostanzioso (il panino) se ci si allena pomeriggio o sera. A riposo
// nessuno dei due — prima il riposo prendeva lo spuntino sostanzioso
// come pomeriggio/sera, e il panino compariva anche nei giorni senza
// palestra (segnalato dall'utente).
export const GYM_TIME_LABELS = {
  riposo: "Riposo",
  mattina: "Mattina",
  pomeriggio: "Pomeriggio",
  sera: "Sera",
};

// Colazione e spuntino del pomeriggio per un dato momento di palestra
// ("riposo" se assente). Un solo punto: scheda, promemoria Telegram e
// lista della spesa devono rispondere tutti allo stesso modo.
export function fixedMealsForGymTime(fixed, gymTime) {
  return {
    colazione: gymTime === "mattina" ? fixed.colazioneSalata : fixed.colazioneDolce,
    spuntinoPomeriggio:
      gymTime === "pomeriggio" || gymTime === "sera" ? fixed.spuntinoPomeriggioSostanzioso : fixed.spuntinoPomeriggioLeggero,
  };
}

// Lunedì→domenica per la riga della palestra — WEEKDAY_LABELS/weekdayKey
// invece partono dalla domenica (getUTCDay()), corretto per il calcolo ma
// scomodo da mostrare in fila: qui è solo l'ordine di visualizzazione.
export const GYM_WEEK_ORDER = ["lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato", "domenica"];

// "Per un mese" dalla data della scheda: un mese di calendario dopo l'inizio
// (non 30 giorni fissi), ultimo giorno incluso. Senza data di inizio il
// farmaco non scade mai.
export function medicineEndKey(startDate) {
  if (!startDate) return null;
  const [y, m, d] = String(startDate).split("-").map(Number);
  if (!y || !m || !d) return null;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const end = new Date(Date.UTC(y, m, Math.min(d, lastDay), 12));
  return end.toISOString().slice(0, 10);
}

export function isMedicineActive(medicine, todayKey) {
  const end = medicineEndKey(medicine?.startDate);
  return !end || todayKey <= end;
}
