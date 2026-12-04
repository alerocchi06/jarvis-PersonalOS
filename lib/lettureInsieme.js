// Le letture veloci della Home (solo il nostro database) che viaggiano insieme in UNA richiesta a /api/insieme (Fase 3).
// Un elenco solo, letto dal telefono (lib/fetchCache.js: quali letture mettere nel pacchetto) e dal server
// (app/api/insieme/route.js: quali accettare). Una lettura nuova della Home si aggiunge qui e nella mappa della rotta.
export const LETTURE_INSIEME = [
  "/api/profile?light=1", "/api/profile", "/api/tasks", "/api/habits", "/api/habits/history",
  "/api/today-summary", "/api/streak", "/api/nutrition",
];
