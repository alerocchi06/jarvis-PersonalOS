// Risposte istantanee a 0 token (100% sul server, nessuna AI chiamata, nessun dato sensibile verso l'esterno)
// condivise da App (lib/agent.js), WhatsApp (lib/whatsappGiro.js) e Telegram.
import * as store from "@/lib/store";
import { getTodayKey, inizioGiorno } from "@/lib/date";
import { getCalendarEvents } from "@/lib/calendar";
import { eRichiestaDisponibilita, eRichiestaDisponibilitaPura, giorniRichiestiDaTesto, calcolaDisponibilita, formattaDisponibilita } from "./disponibilita.js";
import { eRichiestaSpeseMese, calcolaRiepilogoSpeseMese, formattaRiepilogoSpese } from "./riepilogoSpese.js";
import { eRichiestaEsami, preparaProssimiEsami, formattaEsami } from "./riepilogoEsami.js";
import { eRichiestaSera, componiRiepilogoSera } from "./riepilogoSera.js";
import { eRichiestaDebiti, preparaRiepilogoDebiti, formattaRiepilogoDebiti } from "./riepilogoDebiti.js";
import { eRichiestaNutrizioneOggi, componiRiepilogoNutrizione } from "./riepilogoNutrizione.js";
import { eRichiestaAbitudiniOggi, eRichiestaPrestiti, componiRiepilogoAbitudini, formattaPrestiti } from "./riepilogoAbitudini.js";
import { prestitiDalleNote } from "./prestiti.js";

/**
 * Se la domanda è una richiesta secca gestibile a 0 token dal database locale,
 * restituisce { tipo, testo }; altrimenti null (e la domanda prosegue verso l'agente AI).
 */
export async function provaRispostaDiretta(domanda, { markdown = false, disponibilitaAmpia = false } = {}) {
  const tz = process.env.USER_TIMEZONE || "Europe/Rome";
  const formatta = (t) => (markdown ? t : String(t || "").replace(/\*/g, ""));

  const eDisp = disponibilitaAmpia ? eRichiestaDisponibilita(domanda) : eRichiestaDisponibilitaPura(domanda);
  if (eDisp && typeof store.readAppointmentsLight === "function") {
    const [ical, propri] = await Promise.all([
      getCalendarEvents().catch(() => ({ events: [] })),
      store.readAppointmentsLight().catch(() => []),
    ]);
    const giorni = calcolaDisponibilita([...(ical.events || []), ...(propri || [])], {
      giorni: giorniRichiestiDaTesto(domanda),
      timeZone: tz,
    });
    return { tipo: "calendario-diretto", testo: formatta(formattaDisponibilita(giorni)) };
  }

  if (eRichiestaSpeseMese(domanda) && typeof store.readExpensesSince === "function" && typeof store.readProfile === "function") {
    const oggiKey = getTodayKey();
    const inizioMese = inizioGiorno(`${oggiKey.slice(0, 8)}01`);
    // Il profilo leggero non include i limiti né le categorie imparate.
    const [expenses, profilo] = await Promise.all([
      store.readExpensesSince(inizioMese),
      store.readProfile(),
    ]).catch(() => [null, null]);
    if (!expenses || !profilo) {
      return { tipo: "dati-non-disponibili", testo: "Non riesco a leggere le spese e i budget. Riprova tra poco." };
    }
    const txt = formattaRiepilogoSpese(calcolaRiepilogoSpeseMese(expenses, {
      oggiKey, budgets: profilo.expenseBudgets || {}, regole: profilo.expenseRules || [],
    }));
    return { tipo: "spese-diretto", testo: formatta(txt) };
  }

  if (eRichiestaDebiti(domanda) && typeof store.readDebts === "function") {
    const debts = await store.readDebts().catch(() => []);
    return { tipo: "debiti-diretto", testo: formatta(formattaRiepilogoDebiti(preparaRiepilogoDebiti(debts))) };
  }

  if (eRichiestaNutrizioneOggi(domanda) && typeof store.readDailyLog === "function" && typeof store.readProfile === "function") {
    const oggiKey = getTodayKey();
    const [dailyLog, profilo] = await Promise.all([
      store.readDailyLog(oggiKey).catch(() => null),
      store.readProfile({ light: true }).catch(() => ({})),
    ]);
    return { tipo: "nutrizione-diretto", testo: formatta(componiRiepilogoNutrizione({ dailyLog, calorieGoal: profilo.calorieGoal || null })) };
  }

  if (eRichiestaEsami(domanda) && typeof store.readProfile === "function") {
    const profilo = await store.readProfile().catch(() => ({}));
    const esami = preparaProssimiEsami(profilo.university?.exams || [], { oggiKey: getTodayKey(), timeZone: tz });
    return { tipo: "esami-diretto", testo: formatta(formattaEsami(esami)) };
  }

  if (eRichiestaSera(domanda) && typeof store.readTasksForList === "function" && typeof store.readDailyLog === "function") {
    const oggiKey = getTodayKey();
    const da2g = new Date(Date.now() - 2 * 86400000).toISOString();
    const [tasks, dailyLog, expenses, ical, propri, profilo] = await Promise.all([
      store.readTasksForList().catch(() => []),
      store.readDailyLog(oggiKey).catch(() => null),
      typeof store.readExpensesSince === "function" ? store.readExpensesSince(da2g).catch(() => []) : [],
      getCalendarEvents().catch(() => ({ events: [] })),
      typeof store.readAppointmentsLight === "function" ? store.readAppointmentsLight().catch(() => []) : [],
      typeof store.readProfile === "function" ? store.readProfile({ light: true }).catch(() => ({})) : {},
    ]);
    const txt = componiRiepilogoSera({
      oggiKey,
      tasks,
      dailyLog,
      expenses,
      events: [...(ical.events || []), ...(propri || [])],
      calorieGoal: profilo.calorieGoal || null,
      timeZone: tz,
    });
    return { tipo: "sera-diretto", testo: formatta(txt) };
  }

  if (eRichiestaAbitudiniOggi(domanda) && typeof store.readProfile === "function" && typeof store.readDailyLog === "function") {
    const oggiKey = getTodayKey();
    const [profilo, dailyLog] = await Promise.all([
      store.readProfile({ light: true }).catch(() => ({})),
      store.readDailyLog(oggiKey).catch(() => null),
    ]);
    return { tipo: "abitudini-diretto", testo: formatta(componiRiepilogoAbitudini({ habits: profilo.habits || [], dailyLog })) };
  }

  if (eRichiestaPrestiti(domanda) && typeof store.readNoteDi === "function") {
    const note = await store.readNoteDi("prestito").catch(() => []);
    return { tipo: "prestiti-diretto", testo: formatta(formattaPrestiti(prestitiDalleNote(note))) };
  }

  return null;
}
