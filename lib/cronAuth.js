// Chi può far partire un lavoro automatico (/api/cron/*): solo chi porta "Authorization: Bearer <segreto>" (dic 2026).
// Un posto solo invece di tredici copie: il confronto con === si ferma al primo carattere diverso, e il tempo di risposta
// dice quanto del segreto hai indovinato. Qui il confronto dura sempre uguale, e un segreto vuoto o assente non apre mai
// (anche se una rotta nuova dimenticasse di controllarlo prima: "Bearer undefined" non deve mai entrare). Provato in tests/cronAuth.test.mjs.
import { timingSafeEqual } from "./auth.js";

/** I segreti validi (di serie CRON_SECRET; alcune rotte accettano anche RICERCHE_CRON_SECRET, quello della sveglia del database). */
export function segretiCron(nomi = ["CRON_SECRET"]) {
  return nomi.map((n) => process.env[n]).filter((s) => typeof s === "string" && s.length > 0);
}

/** true se l'intestazione porta uno dei segreti. Nessun segreto configurato = nessuno entra. */
export function cronAutorizzato(request, nomi) {
  const segreti = segretiCron(nomi);
  if (!segreti.length) return false;
  const h = request.headers.get("authorization") || "";
  if (!h.startsWith("Bearer ")) return false;
  const dato = h.slice(7);
  let ok = false;
  for (const s of segreti) ok = timingSafeEqual(dato, s) || ok;   // senza fermarsi al primo: stesso tempo comunque vada
  return ok;
}
