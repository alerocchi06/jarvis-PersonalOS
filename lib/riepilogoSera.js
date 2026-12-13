// Gli avvisi nuovi decisi il 4 dic 2026 (l'utente: "tienile tutte tranne quella del budget"): il riepilogo della sera, un solo
// messaggio invece di tanti avvisi sparsi, e gli esami 7 giorni prima e il giorno prima. Pura: provata in tests/riepilogoSera.test.mjs.
// Chi la usa: app/api/cron/sera (la sera) e app/api/cron/morning-briefing (gli esami, al mattino).

const giorniFra = (da, a) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / 86400000);
const oraRoma = (iso) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
import { titoloBreve } from "./titoloBreve.js";
import { calcolaCheckin, formattaTratta } from "./voli.js";
const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
export const domaniDi = (oggi) => new Date(Date.parse(`${oggi}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** Gli esami di cui avvisare oggi: quelli fra 7 giorni e quelli di domani. [{ esame, giorni, titolo, testo }] */
export function esamiDaAvvisare(esami = [], oggi) {
  return esami
    .filter((e) => e?.subject && /^\d{4}-\d{2}-\d{2}$/.test(e.date || ""))
    .map((e) => ({ esame: e, giorni: giorniFra(oggi, e.date) }))
    .filter((x) => x.giorni === 7 || x.giorni === 1)
    .map(({ esame, giorni }) => {
      const dove = [esame.time ? `ore ${esame.time}` : null, esame.location].filter(Boolean).join(", ");
      const argomenti = (esame.topics || []).length;
      const fatti = (esame.topics || []).filter((t) => t.done).length;
      return {
        esame,
        giorni,
        titolo: giorni === 1 ? `Domani l'esame di ${esame.subject}` : `Tra una settimana l'esame di ${esame.subject}`,
        testo: [dove ? `L'esame è ${giorni === 1 ? "domani" : "tra 7 giorni"}${dove ? ` (${dove})` : ""}.` : null, argomenti ? `Argomenti preparati: ${fatti} su ${argomenti}.` : null].filter(Boolean).join(" ") || `L'esame di ${esame.subject} è ${giorni === 1 ? "domani" : "tra 7 giorni"}.`,
      };
    });
}

/**
 * Il riepilogo della sera: com'è andata oggi e cosa c'è domani. eventi: tutti quelli che l'app conosce (calendario + propri);
 * le lezioni contano come impegni. Restituisce { titolo, testo, breve }: testo intero per la pagina Notifiche, breve per il telefono.
 */
export function riepilogoSera({ taskFatti = 0, aperti = 0, abitudiniFatte = 0, abitudiniTotali = 0, eventi = [], esami = [], voli = [], oggi, adesso = new Date() }) {
  const domani = domaniDi(oggi);
  const diDomani = eventi.filter((e) => e?.start && giornoRoma(e.start) === domani).sort((a, b) => a.start.localeCompare(b.start));
  const conOra = diDomani.filter((e) => !e.allDay);
  const righe = [];
  const oggiParti = [];
  if (taskFatti) oggiParti.push(taskFatti === 1 ? "1 task chiuso" : `${taskFatti} task chiusi`);
  if (abitudiniTotali) oggiParti.push(`abitudini ${abitudiniFatte} su ${abitudiniTotali}`);
  righe.push(oggiParti.length ? `Oggi: ${oggiParti.join(", ")}.` : "Oggi niente di segnato.");
  if (aperti) righe.push(aperti === 1 ? "Resta 1 task aperto per oggi." : `Restano ${aperti} task aperti per oggi.`);
  if (conOra.length) {
    righe.push(`Domani: ${conOra.length === 1 ? "un impegno" : `${conOra.length} impegni`}, il primo alle ${oraRoma(conOra[0].start)} (${titoloBreve(conOra[0].title)}).`);
  } else {
    righe.push("Domani nessun impegno a orario.");
  }
  const tuttoIlGiorno = diDomani.filter((e) => e.allDay).map((e) => titoloBreve(e.title));
  if (tuttoIlGiorno.length) righe.push(`Domani è anche: ${tuttoIlGiorno.slice(0, 3).join(", ")}.`);
  const voliDomani = (voli || []).map((x) => x?.volo || x).filter((v) => v?.data === domani);
  for (const v of voliDomani) {
    const chi = [v.compagnia, v.numeroVolo].filter(Boolean).join(" ") || "Volo";
    const tratta = formattaTratta(v);
    const calc = calcolaCheckin(v, adesso);
    const dettagli = [
      v.ora ? `alle ${v.ora}` : null,
      v.terminal || null,
      v.codice ? `PNR ${v.codice}` : null,
      calc.stato === "aperto" ? "check-in aperto" : null,
    ].filter(Boolean).join(" · ");
    righe.push(`✈️ Domani: ${chi}${tratta ? ` (${tratta})` : ""}${dettagli ? ` — ${dettagli}` : ""}.`);
  }
  const prossimo = esami.filter((e) => e?.subject && e.date > oggi).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (prossimo) {
    const g = giorniFra(oggi, prossimo.date);
    if (g <= 21) righe.push(`Esame di ${prossimo.subject} ${g === 1 ? "domani" : `tra ${g} giorni`}.`);
  }
  const breve = voliDomani.length
    ? `✈️ Domani ${[voliDomani[0].compagnia, voliDomani[0].numeroVolo].filter(Boolean).join(" ") || "volo"}${voliDomani[0].ora ? ` alle ${voliDomani[0].ora}` : ""}`
    : conOra.length
      ? `Domani si parte alle ${oraRoma(conOra[0].start)} — ${titoloBreve(conOra[0].title)}`
      : righe[0];
  return { titolo: "La giornata, in breve", testo: righe.join("\n"), breve };
}
