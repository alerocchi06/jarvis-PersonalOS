import { readDailyLogs } from "@/lib/store";
import { getDateKey } from "@/lib/date";

function isDayDone(log) {
  return Boolean(
    log?.habits && Object.values(log.habits).some((v) => v === true || (typeof v === "number" && v > 0))
  );
}

// Giorni consecutivi, contando all'indietro da oggi, con almeno un'abitudine
// completata. Centoventi giorni bastano abbondanti per qualunque striscia
// reale — molto più leggero che rileggere ogni log giornaliero mai scritto.
// Estratta qui perché sia /api/profile sia /api/widget la usano allo stesso
// modo: un solo posto dove questo calcolo vive.
//
// Oggi non ancora spuntato non è un giorno perso — è solo non ancora
// finito. Partire a contare da oggi faceva sparire la striscia ogni
// mattina prima che l'utente avesse il tempo di spuntare qualcosa (bug
// segnalato): se oggi non risulta ancora fatto, si comincia a contare da
// ieri, così una striscia vera resta visibile per tutto il giorno.
function computeStreak(dailyLogsByDate) {
  const cursor = new Date();
  if (!isDayDone(dailyLogsByDate[getDateKey(cursor)])) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (isDayDone(dailyLogsByDate[getDateKey(cursor)])) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// La striscia più lunga negli stessi 120 giorni: il record personale da
// mettere accanto a quella in corso ("record 12" finché non lo pareggi,
// "🏆 record!" quando lo eguagli o lo superi). Nessuna lettura in più —
// gli stessi log che già servono per la striscia.
function computeBestStreak(dailyLogsByDate) {
  const dates = Object.keys(dailyLogsByDate).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const date of dates) {
    if (!isDayDone(dailyLogsByDate[date])) { run = 0; prev = null; continue; }
    const consecutive = prev && (new Date(date) - new Date(prev)) / 86400000 === 1;
    run = consecutive ? run + 1 : 1;
    prev = date;
    if (run > best) best = run;
  }
  return best;
}

// Quanti dei sette giorni fino a oggi (oggi compreso) hanno almeno un'abitudine fatta: la costanza della settimana, che non si
// azzera con un giorno perso (idea dalla ricerca sulle abitudini: meglio "5 giorni su 7" di una striscia che torna a 1).
function computeSettimana(dailyLogsByDate) {
  const cursor = new Date();
  let giorni = 0;
  for (let i = 0; i < 7; i++) {
    if (isDayDone(dailyLogsByDate[getDateKey(cursor)])) giorni++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return giorni;
}

// { current, best, settimana } — chi vuole solo il numero (i chiamanti di sempre)
// legge `current`; readStreakDetails è la stessa lettura con anche il record.
export async function readStreakDetails() {
  try {
    const today = new Date();
    const lookback = new Date(today);
    lookback.setDate(lookback.getDate() - 120);
    const recentLogs = await readDailyLogs(getDateKey(lookback), getDateKey(today), { columns: "date,habits" });
    const dailyLogsByDate = Object.fromEntries(recentLogs.map((l) => [l.date, l]));
    const current = computeStreak(dailyLogsByDate);
    return { current, best: Math.max(current, computeBestStreak(dailyLogsByDate)), settimana: computeSettimana(dailyLogsByDate) };
  } catch (error) {
    console.error("striscia non calcolata, continuo con 0:", error);
    return { current: 0, best: 0, settimana: 0 };
  }
}

export async function readStreak() {
  try {
    const today = new Date();
    const lookback = new Date(today);
    lookback.setDate(lookback.getDate() - 120);
    const recentLogs = await readDailyLogs(getDateKey(lookback), getDateKey(today), { columns: "date,habits" });
    const dailyLogsByDate = Object.fromEntries(recentLogs.map((l) => [l.date, l]));
    return computeStreak(dailyLogsByDate);
  } catch (error) {
    // /api/profile e /api/widget leggono la striscia insieme al resto in
    // un solo Promise.all — un intoppo passeggero qui (visto in pratica:
    // "JWT issued at future", un errore Supabase transitorio che sparisce
    // da solo al tentativo successivo) non deve far sparire nome, città e
    // abitudini insieme a un numero che si aggiorna comunque al giro dopo.
    console.error("striscia non calcolata, continuo con 0:", error);
    return 0;
  }
}
