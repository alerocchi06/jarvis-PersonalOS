// La Scorciatoia di Salute manda sempre le stesse chiavi: appena passata la mezzanotte il giorno nuovo non ha ancora campioni e
// arrivano tutte vuote. Non è un errore ("nessun campo riconosciuto" spaventava e basta): non c'è niente di nuovo da salvare.
export const CAMPI_SALUTE = ["weight", "bodyFat", "leanMass", "steps", "activeEnergy", "sleepHours", "sonnoCampioni", "restingHeartRate", "hrv", "watchWorkouts", "workouts", "dietaryKcal", "dietaryProtein", "dietaryCarbs", "dietaryFat"];

const vuoto = (v) => v === null || v === undefined || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);

export function soloCampiVuoti(body) {
  const noti = CAMPI_SALUTE.filter((k) => k in (body || {}));
  return noti.length > 0 && noti.every((k) => vuoto(body[k]));
}
