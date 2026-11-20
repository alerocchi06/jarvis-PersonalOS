// Un farmaco ha un orario libero ("08:00", o solo "mattina"/"pomeriggio"/
// "sera" quando la scheda non è più precisa) — il promemoria invece può
// scattare solo a orari fissi (il piano Vercel di questo progetto esegue
// i cron una volta al giorno ciascuno, mai ogni ora), quindi ogni orario
// libero va incastrato in una delle tre fasce controllate davvero:
// mattina alle 6 UTC (insieme al riepilogo mattutino), pomeriggio alle 12
// UTC, sera alle 18 UTC (vedi vercel.json e app/api/cron/medicine-reminders).
// Un solo posto dove sta questa regola, usato sia dal cron sia da
// qualunque UI che voglia mostrare "quando" senza reinventare il calcolo.
export const PERIODS = ["mattina", "pomeriggio", "sera"];

export function periodForTime(time) {
  const t = (time || "").trim().toLowerCase();
  if (PERIODS.includes(t)) return t;
  const match = t.match(/^(\d{1,2})/);
  if (!match) return "mattina";
  const hour = Number(match[1]);
  if (hour < 12) return "mattina";
  if (hour < 18) return "pomeriggio";
  return "sera";
}
