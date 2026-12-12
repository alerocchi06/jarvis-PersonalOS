import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readState, readAppointments } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { sendPush } from "@/lib/push";
import { getTodayKey, getDateKey } from "@/lib/date";
import { readStreak } from "@/lib/streak";
import { APP } from "@/lib/app";
import { fasciaEffettiva } from "@/lib/rimanda";
import { esamiDaAvvisare } from "@/lib/riepilogoSera";
import { notifica } from "@/lib/notifica";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Il riepilogo mattutino — Jarvis che avvisa lui, invece di aspettare che
// tu gli scriva. Chiamata da Vercel Cron (vercel.json), una volta al
// giorno. Fuori dal cancello per forza, come il webhook di Telegram — un
// cron non ha un cookie di sessione — ma si protegge con CRON_SECRET,
// che Vercel manda da solo in Authorization quando è impostato.
export async function GET(request) {
  // Fallisce chiusa, non aperta: se CRON_SECRET sparisse per sbaglio dalle
  // variabili d'ambiente, questa rotta manderebbe un riepilogo vero (con
  // task e appuntamenti) a chiunque la chiami, senza nessun controllo —
  // meglio un 500 esplicito che una rotta pubblica per errore.
  if (!process.env.CRON_SECRET) {
    console.error("riepilogo mattutino: CRON_SECRET non impostata, rifiuto per sicurezza");
    return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  }
  if (!cronAutorizzato(request)) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  // Questa rotta manda una notifica push vera: verificarla con una
  // chiamata normale la fa arrivare davvero. Con ?prova=1 calcola lo
  // stesso testo e lo restituisce senza mandare niente — come
  // /api/cron/reminders.
  const prova = request.nextUrl.searchParams.get("prova") === "1";

  const today = getTodayKey();

  // getCalendarEvents() dipende da un servizio esterno (l'iCal di terzi) —
  // se è irraggiungibile anche solo per un attimo, non deve far perdere
  // tutto il riepilogo: task e appuntamenti propri di Jarvis restano
  // comunque validi e vale la pena mandarli, un giorno senza gli eventi
  // esterni è meglio di un giorno senza niente.
  const [state, icalResult] = await Promise.all([
    readState(),
    getCalendarEvents().catch((error) => {
      console.error("riepilogo mattutino: calendario esterno non raggiungibile, continuo senza:", error);
      return { events: [] };
    }),
  ]);

  // Interruttore in Impostazioni → Notifiche: spento, il cron gira lo
  // stesso (Vercel lo chiama comunque ogni giorno) ma non manda niente.
  if (state.profile.morningBriefingEnabled === false) {
    return NextResponse.json({ ok: true, skipped: "riepilogo mattutino disattivato" });
  }

  // readAppointments(), non state.appointments: lo stato arriva senza i
  // documenti (vedi readState in lib/store.js) e qui i biglietti servono
  // davvero — sono la ragione del 🎫 e dell'invio più sotto.
  const ownEvents = (await readAppointments()).map((a) => ({ title: a.title, start: a.start, calendar: `${APP.nome}`, documents: a.documents || [] }));
  const todayEvents = [...icalResult.events, ...ownEvents]
    .filter((e) => getDateKey(new Date(e.start)) === today)
    .sort((a, b) => a.start.localeCompare(b.start));

  // la fascia vera: un task rimandato a oggi conta come di oggi (lib/rimanda.js)
  const oggiKey = getTodayKey();
  const conFascia = state.tasks.map((t) => ({ ...t, fascia: fasciaEffettiva(t, oggiKey) }));
  const todayTasks = conFascia.filter((t) => !t.completedAt && t.fascia === "oggi");
  const overdueTasks = conFascia.filter((t) => !t.completedAt && t.fascia === "in-ritardo");
  const weekGoalTasks = state.tasks.filter((t) => !t.completedAt && t.periodo === "settimana").slice(0, 5);

  const lines = [`☀️ Buongiorno, ${state.profile.name || ""}. Ecco la giornata:`];

  lines.push("");
  if (todayEvents.length === 0) {
    lines.push("📅 Nessun impegno in calendario oggi.");
  } else {
    lines.push("📅 In calendario:");
    for (const e of todayEvents) {
      const time = e.allDay
        ? "tutto il giorno"
        : new Date(e.start).toLocaleTimeString("it-IT", {
            timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
            hour: "2-digit",
            minute: "2-digit",
          });
      const ticketMark = e.documents?.length ? " 🎫" : "";
      lines.push(`  ${time} — ${e.title}${ticketMark}`);
    }
  }

  if (overdueTasks.length > 0) {
    lines.push("");
    lines.push("⚠️ In ritardo:");
    for (const t of overdueTasks.slice(0, 8)) lines.push(`  • ${t.title}`);
  }

  lines.push("");
  if (todayTasks.length === 0) {
    lines.push("✅ Nessun task per oggi.");
  } else {
    lines.push("✅ Da fare oggi:");
    for (const t of todayTasks.slice(0, 8)) lines.push(`  • ${t.title}`);
  }

  if (weekGoalTasks.length > 0) {
    lines.push("");
    lines.push("🎯 Obiettivi della settimana:");
    for (const t of weekGoalTasks) lines.push(`  • ${t.title}`);
  }

  // Il promemoria del sabato per il peso al medico vive dentro questo
  // stesso messaggio, non in un cron a parte — un solo avviso al mattino,
  // non due che arrivano quasi insieme. new Date().getUTCDay() dal
  // giorno-chiave (non da new Date() diretto) per restare nel fuso giusto.
  const [y, m, d] = today.split("-").map(Number);
  const isSaturday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() === 6;
  const weightReminderOn = isSaturday && state.profile.weightReminderEnabled !== false;
  if (weightReminderOn) {
    lines.push("");
    lines.push("⚖️ È sabato — ricordati di mandare il peso al dottore.");
  }

  // Riepilogo settimanale, solo il lunedì, stessa idea del promemoria del
  // sabato sopra — un pezzo in più nello stesso messaggio del giorno
  // giusto, non un cron a parte né un secondo messaggio quasi insieme.
  const isMonday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() === 1;
  if (isMonday && state.profile.weeklySummaryEnabled !== false) {
    const weekAgo = new Date(Date.UTC(y, m - 1, d, 12));
    weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);

    const tasksClosed = state.tasks.filter((t) => t.completedAt && new Date(t.completedAt) >= weekAgo);
    const weekSpending = (state.expenses || [])
      .filter((e) => e.amount != null && e.kind !== "entrata" && new Date(e.createdAt) >= weekAgo)
      .reduce((sum, e) => sum + e.amount, 0);
    const streak = await readStreak().catch(() => null);

    lines.push("");
    lines.push("📊 La settimana appena passata:");
    lines.push(`  • ${tasksClosed.length} task chius${tasksClosed.length === 1 ? "o" : "i"}`);
    lines.push(`  • € ${weekSpending.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} di spese`);
    if (streak != null) lines.push(`  • striscia abitudini: ${streak} giorn${streak === 1 ? "o" : "i"}`);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const briefingUrl = `${appUrl}/?screen=home`;

  const documentsToSend = todayEvents.reduce((n, e) => n + (e.documents || []).length, 0);
  // gli esami fra 7 giorni e quelli di domani (4 dic 2026): un avviso a parte, oltre al riepilogo
  const esami = esamiDaAvvisare(state.profile.university?.exams || [], today);
  if (prova) {
    return NextResponse.json({ ok: true, prova: true, inviato: false, testo: lines.join("\n"), events: todayEvents.length, tasks: todayTasks.length, overdue: overdueTasks.length, allegati: documentsToSend, esami: esami.map((e) => e.titolo) });
  }
  for (const e of esami) {
    await notifica({ tipo: "esame", titolo: e.titolo, testo: e.testo, breve: e.titolo }).catch(() => {});
  }

  // I biglietti degli eventi di oggi (🎫 nel testo) sono già visibili
  // nell'app, dentro l'appuntamento in Calendario (CardCalendario.js) —
  // niente da allegare come faceva sendDocument su Telegram, il tocco
  // sulla notifica porta già lì.
  await sendPush({
    title: "☀️ Buongiorno",
    body: lines.join("\n").replace(/^☀️ Buongiorno, [^\n]*\n\n?/, ""),
    url: briefingUrl,
    tag: "morning-briefing",
  });

  await eseguiAutomazioni({ tipo: "programma", fascia: "mattina" });
  if (new Date(`${today}T12:00:00Z`).getUTCDay() === 1) {
    await eseguiAutomazioni({ tipo: "programma", fascia: "lunedi_mattina" });
  }

  return NextResponse.json({ ok: true, events: todayEvents.length, tasks: todayTasks.length, overdue: overdueTasks.length, allegati: documentsToSend });
}
