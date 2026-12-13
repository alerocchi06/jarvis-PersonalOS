import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readProfile, readDailyLog } from "@/lib/store";
import { sendPush } from "@/lib/push";
import { getTodayKey, getCurrentHour, getHourOf } from "@/lib/date";
import { periodForTime } from "@/lib/medicineSchedule";
import { weekdayKeyFromDateKey, fixedMealsForGymTime, isMedicineActive } from "@/lib/dietPlan";
import { APP } from "@/lib/app";

// Chiamata da Vercel Cron cinque volte al giorno (vercel.json), un
// controllo per ogni pasto della dieta — colazione, spuntino mattina,
// pranzo, spuntino pomeriggio, cena, ognuno alla fine della sua fascia
// oraria (vedi CHECKPOINTS sotto). Fuori dal cancello per forza, protetta
// da CRON_SECRET come gli altri cron.
//
// Non c'è modo di sapere da un pasto REGISTRATO a quale scheda della
// dieta corrisponde (un pasto salva solo descrizione e orario, non "questo
// è la colazione") — qui si gira il problema al contrario: si guarda SE
// è stato registrato qualcosa nella FASCIA ORARIA di quel pasto, non se
// corrisponde a quel pasto esatto. Impreciso quanto un pasto fuori orario
// (una colazione tardissima può cadere nella fascia dello spuntino), ma
// vero nella grande maggioranza dei casi — molto meglio di un conto
// "esatto" su un dato che l'app non ha.
const CHECKPOINTS = [
  { untilHour: 10, mealSlot: "colazione", medicinePeriod: "mattina" },
  { untilHour: 13, mealSlot: "spuntinoMattina", medicinePeriod: null },
  { untilHour: 16, mealSlot: "pranzo", medicinePeriod: "pomeriggio" },
  { untilHour: 19, mealSlot: "spuntinoPomeriggio", medicinePeriod: null },
  { untilHour: 24, mealSlot: "cena", medicinePeriod: "sera" },
];

const MEAL_TITLES = {
  colazione: "Colazione",
  spuntinoMattina: "Spuntino mattina",
  pranzo: "Pranzo",
  spuntinoPomeriggio: "Spuntino pomeriggio",
  cena: "Cena",
};
const E_SPUNTINO = new Set(["spuntinoMattina", "spuntinoPomeriggio"]);

// Cosa dice la dieta per questo pasto, oggi — la scelta salata/dolce e
// leggero/sostanzioso è fixedMealsForGymTime, la stessa di CardSalute.js.
function descriptionFor(mealSlot, dietPlan, gymTime, weekdayKey) {
  switch (mealSlot) {
    case "colazione":
      return fixedMealsForGymTime(dietPlan.fixed, gymTime).colazione;
    case "spuntinoMattina":
      return dietPlan.fixed.spuntinoMattina;
    case "pranzo":
      return dietPlan.weekly?.[weekdayKey]?.pranzo;
    case "spuntinoPomeriggio":
      return fixedMealsForGymTime(dietPlan.fixed, gymTime).spuntinoPomeriggio;
    case "cena":
      return dietPlan.weekly?.[weekdayKey]?.cena;
    default:
      return null;
  }
}

// Quale pasto compete a questo giro.
//
// Prima veniva dedotto dall'orologio, e questo era il bug: i cron di Vercel
// non sono puntuali — misurati 55 minuti di ritardo su questo progetto. Un
// giro che parte in ritardo si sveglia nella fascia del pasto SUCCESSIVO,
// lo annuncia al posto del proprio, e poi il cron di quel pasto lo annuncia
// di nuovo: un promemoria doppio e uno mai mandato. Con cinque minuti di
// ritardo in più, il cron delle 9:00 (colazione) sarebbe diventato lo
// spuntino di mattina.
//
// Ora il pasto arriva da vercel.json (?slot=colazione) e un ritardo non lo
// sposta più. L'orologio resta come rete di sicurezza per una chiamata a
// mano senza slot — ma si fa sentire nei log, perché in produzione
// significa che la query non è arrivata fin qui.
function checkpointIndexFor(searchParams) {
  const slot = searchParams.get("slot");
  if (slot) {
    const index = CHECKPOINTS.findIndex((c) => c.mealSlot === slot);
    if (index !== -1) return index;
    console.error(`promemoria: slot "${slot}" sconosciuto, torno all'orologio`);
  } else {
    console.warn("promemoria: nessuno slot nella richiesta, torno all'orologio");
  }
  const hour = getCurrentHour();
  const byHour = CHECKPOINTS.findIndex((c) => hour < c.untilHour);
  return byHour === -1 ? CHECKPOINTS.length - 1 : byHour;
}

export async function GET(request) {
  try {

    if (!process.env.CRON_SECRET) {
      console.error("promemoria: CRON_SECRET non impostata, rifiuto per sicurezza");
      return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
    }
    if (!cronAutorizzato(request)) {
      return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
    }

    // Questa rotta manda una notifica push vera: verificarla con una
    // chiamata normale la fa arrivare davvero sul telefono/computer. Con
    // ?prova=1 calcola esattamente lo stesso testo e lo restituisce senza
    // mandarlo — che è quello che serve per controllare se funziona.
    const { searchParams } = request.nextUrl;
    const prova = searchParams.get("prova") === "1";

    const profile = await readProfile();
    const checkpointIndex = checkpointIndexFor(searchParams);
    const checkpoint = CHECKPOINTS[checkpointIndex];
    const windowStart = checkpointIndex > 0 ? CHECKPOINTS[checkpointIndex - 1].untilHour : 0;

    const today = getTodayKey();
    const log = await readDailyLog(today);
    const lines = [];
    const actions = [];
    const pushData = {};
    let haMedicine = false;
    let haPasto = false;

    if (profile.medicineRemindersEnabled !== false && checkpoint.medicinePeriod) {
      const medicines = profile.dietPlan?.medicines || [];
      const taken = log.medicines || {};
      const due = medicines.filter((m) => isMedicineActive(m, today) && periodForTime(m.time) === checkpoint.medicinePeriod && !taken[m.name]);
      if (due.length > 0) {
        haMedicine = true;
        const elenco = due.map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name)).join(" · ");
        lines.push(`💊 Medicine (${checkpoint.medicinePeriod}): ${elenco}`);
        actions.push({ action: "medicine-taken", title: "💊 Presa" });
        pushData.medicines = due.map((m) => m.name);
      }
    }

    // In modalità vacanza non ricordiamo i pasti della dieta (le medicine sì, sopra).
    const inVacanza = profile.vacationMode === true && (!profile.vacationUntil || profile.vacationUntil >= today);
    if (profile.mealRemindersEnabled !== false && !inVacanza) {
      const dietPlan = profile.dietPlan;
      if (dietPlan) {
        const weekdayKey = weekdayKeyFromDateKey(today);
        const gymTime = profile.gymSchedule?.[weekdayKey] || "riposo";
        const description = descriptionFor(checkpoint.mealSlot, dietPlan, gymTime, weekdayKey);
        const loggedInWindow = (log.meals || []).some((m) => {
          const h = getHourOf(new Date(m.time));
          return h >= windowStart && h < checkpoint.untilHour;
        });
        if (description && !loggedInWindow) {
          haPasto = true;
          actions.push({ action: "meal-log", title: "🍽️ Registra" });
          pushData.meal = { key: checkpoint.mealSlot, description, totalKcal: dietPlan.target?.kcal };
          lines.push(`🍽️ ${MEAL_TITLES[checkpoint.mealSlot] || "Pasto"}: ${description}`);
        }
      }
    }

    const testo = lines.join("\n").trim();

    if (lines.length === 0) {
      return NextResponse.json({ ok: true, mealSlot: checkpoint.mealSlot, skipped: "niente da ricordare in questa fascia" });
    }

    const titoloPasto = MEAL_TITLES[checkpoint.mealSlot] || APP.nome;
    const title = haMedicine && haPasto
      ? `🍽️ ${titoloPasto} & 💊 Medicine`
      : haMedicine
        ? `💊 Medicine (${checkpoint.medicinePeriod})`
        : `🍽️ ${titoloPasto}`;
    // Gli spuntini senza medicine restano una notifica leggera sul telefono (con tasto Registra) senza intasare WhatsApp.
    const mandaWhatsApp = haMedicine || !E_SPUNTINO.has(checkpoint.mealSlot);

    if (prova) {
      return NextResponse.json({ ok: true, prova: true, mealSlot: checkpoint.mealSlot, inviato: false, whatsapp: mandaWhatsApp, title, testo });
    }

    await sendPush({
      title,
      body: testo,
      url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=home${actions.length > 0 ? `&quick=${encodeURIComponent(JSON.stringify(pushData))}` : ""}`,
      tag: "reminder",
      actions,
      data: pushData,
      whatsapp: mandaWhatsApp,
    });
    return NextResponse.json({ ok: true, mealSlot: checkpoint.mealSlot, inviato: true, whatsapp: mandaWhatsApp });

  } catch (error) {
    console.error("GET /api/cron/reminders fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
