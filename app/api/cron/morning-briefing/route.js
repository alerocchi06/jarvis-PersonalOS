import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readProfile, readTasksForList, readAppointmentsLight, readExpensesSince, readExpensesForSubscriptions } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { sendPush } from "@/lib/push";
import { getTodayKey, getDateKey } from "@/lib/date";
import { readStreak } from "@/lib/streak";
import { APP, haFunzione } from "@/lib/app";
import { esamiDaAvvisare } from "@/lib/riepilogoSera";
import { notifica } from "@/lib/notifica";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { elencaVoliDaViaggi, calcolaCheckin, formattaTratta } from "@/lib/voli";
import { abbonamentiInScadenza } from "@/lib/abbonamentiScadenza";
import { settimaneDiFuoco } from "@/lib/uniFrase";

export const maxDuration = 60;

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
  const [profile, tasks, ownRaw, icalResult, subExpenses] = await Promise.all([
    readProfile(),
    readTasksForList(),
    readAppointmentsLight(),
    getCalendarEvents().catch((error) => {
      console.error("riepilogo mattutino: calendario esterno non raggiungibile, continuo senza:", error);
      return { events: [] };
    }),
    readExpensesForSubscriptions().catch(() => []),
  ]);

  // Interruttore in Impostazioni → Notifiche: spento, il cron gira lo
  // stesso (Vercel lo chiama comunque ogni giorno) ma non manda niente.
  if (profile.morningBriefingEnabled === false) {
    return NextResponse.json({ ok: true, skipped: "riepilogo mattutino disattivato" });
  }

  const voliOggi = elencaVoliDaViaggi(profile.trips || []).filter((x) => x.volo.data === today);
  const oraLocaleDi = (iso) => new Date(iso).toLocaleTimeString("it-IT", {
    timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
  });
  const eVoloGiaInSezione = (ev) => {
    if (!voliOggi.length) return false;
    const titolo = String(ev?.title || "").toLowerCase();
    const oraEv = ev?.start && !ev.allDay ? oraLocaleDi(ev.start) : "";
    return voliOggi.some(({ volo: v }) => {
      const num = String(v.numeroVolo || "").replace(/\s+/g, "").toLowerCase();
      if (num && titolo.replace(/\s+/g, "").includes(num)) return true;
      return /\b(volo|flight)\b/i.test(titolo) && v.ora && oraEv === v.ora;
    });
  };

  const ownEvents = ownRaw.map((a) => ({ title: a.title, start: a.start, calendar: `${APP.nome}`, documentsCount: a.documentsCount || 0 }));
  const todayEvents = [...icalResult.events, ...ownEvents]
    .filter((e) => getDateKey(new Date(e.start)) === today)
    .sort((a, b) => a.start.localeCompare(b.start));
  const eventiCalendario = todayEvents.filter((e) => !eVoloGiaInSezione(e));

  // readTasksForList() applica già fasciaEffettiva(t, oggi)
  const todayTasks = tasks.filter((t) => !t.completedAt && t.fascia === "oggi");
  const overdueTasks = tasks.filter((t) => !t.completedAt && t.fascia === "in-ritardo");
  const weekGoalTasks = tasks.filter((t) => !t.completedAt && t.periodo === "settimana").slice(0, 5);

  const lines = [`☀️ Buongiorno, ${profile.name || ""}. Ecco la giornata:`];

  const giornoVuoto = eventiCalendario.length === 0 && voliOggi.length === 0 && todayTasks.length === 0 && overdueTasks.length === 0;
  if (giornoVuoto) {
    lines.push("");
    lines.push("📅 Nessun impegno e nessun task segnato per oggi.");
  } else if (eventiCalendario.length > 0) {
    lines.push("");
    lines.push("*📅 In calendario*");
    for (const e of eventiCalendario) {
      const time = e.allDay ? "tutto il giorno" : oraLocaleDi(e.start);
      const ticketMark = (e.documentsCount || e.documents?.length) ? " 🎫" : "";
      lines.push(`• ${time} — ${e.title}${ticketMark}`);
    }
  }

  // Voli di oggi salvati in Viaggi: terminal, PNR e stato check-in subito a portata di mano
  if (voliOggi.length > 0) {
    lines.push("");
    lines.push("*✈️ Voli di oggi*");
    for (const { volo: v } of voliOggi) {
      const calc = calcolaCheckin(v);
      const chi = [v.compagnia, v.numeroVolo].filter(Boolean).join(" ") || "Volo";
      const tratta = formattaTratta(v);
      const dettagli = [
        v.ora || null,
        v.terminal || null,
        v.codice ? `PNR ${v.codice}` : null,
        calc.stato === "aperto" ? "check-in aperto" : null,
      ].filter(Boolean).join(" · ");
      lines.push(`• ${chi}${tratta ? ` (${tratta})` : ""}${dettagli ? ` — ${dettagli}` : ""}`);
    }
  }

  if (!giornoVuoto) {
    if (overdueTasks.length > 0) {
      lines.push("");
      lines.push("*⚠️ In ritardo*");
      for (const t of overdueTasks.slice(0, 8)) lines.push(`• ${t.title}`);
    }

    lines.push("");
    if (todayTasks.length === 0) {
      lines.push("✅ Nessun task per oggi.");
    } else {
      lines.push("*✅ Da fare oggi*");
      for (const t of todayTasks.slice(0, 8)) lines.push(`• ${t.title}`);
    }
  }

  // Esami tra 7 giorni o domani + eventuale settimana di fuoco entro 10 giorni:
  // tutto accorpato nel buongiorno invece di mandare notifiche separate.
  const tuttiEsami = profile.university?.exams || [];
  const esami = esamiDaAvvisare(tuttiEsami, today);
  const fuoco = haFunzione("universita") ? settimaneDiFuoco(tuttiEsami, today, { orizzonteGiorni: 10 })[0] : null;
  if (esami.length > 0 || fuoco) {
    lines.push("");
    lines.push("*🎓 Università*");
    for (const e of esami) lines.push(`• ${e.titolo} — ${e.testo}`);
    if (fuoco) lines.push(`• 🔥 Settimana di fuoco tra ${fuoco.traGiorni === 0 ? "oggi" : `${fuoco.traGiorni}g`}: ${fuoco.etichetta}`);
  }

  // Addebiti abbonamenti in arrivo nei prossimi 2 giorni: visibili nel buongiorno senza notifiche extra
  const abbonamentiDomani = abbonamentiInScadenza(subExpenses, 2, today);
  if (abbonamentiDomani.length > 0) {
    lines.push("");
    lines.push("*💳 Addebiti in arrivo*");
    for (const a of abbonamentiDomani.slice(0, 4)) {
      const eur = Number.isFinite(Number(a.importo)) ? `€ ${Number(a.importo).toFixed(2).replace(".", ",")}` : "";
      lines.push(`• ${a.descrizione}${eur ? ` (${eur})` : ""} — ${a.when}`);
    }
  }

  if (weekGoalTasks.length > 0) {
    lines.push("");
    lines.push("*🎯 Obiettivi della settimana*");
    for (const t of weekGoalTasks) lines.push(`• ${t.title}`);
  }

  // Il promemoria del sabato per il peso al medico vive dentro questo
  // stesso messaggio, non in un cron a parte — un solo avviso al mattino,
  // non due che arrivano quasi insieme. new Date().getUTCDay() dal
  // giorno-chiave (non da new Date() diretto) per restare nel fuso giusto.
  const [y, m, d] = today.split("-").map(Number);
  const isSaturday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() === 6;
  const weightReminderOn = isSaturday && profile.weightReminderEnabled !== false;
  if (weightReminderOn) {
    lines.push("");
    lines.push("⚖️ È sabato — ricordati di mandare il peso al dottore.");
  }

  // Riepilogo settimanale, solo il lunedì, stessa idea del promemoria del
  // sabato sopra — un pezzo in più nello stesso messaggio del giorno
  // giusto, non un cron a parte né un secondo messaggio quasi insieme.
  const isMonday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() === 1;
  if (isMonday && profile.weeklySummaryEnabled !== false) {
    const weekAgo = new Date(Date.UTC(y, m - 1, d, 12));
    weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);

    const tasksClosed = tasks.filter((t) => t.completedAt && new Date(t.completedAt) >= weekAgo);
    const [weekExpenses, streak] = await Promise.all([
      readExpensesSince(weekAgo.toISOString()).catch(() => []),
      readStreak().catch(() => null),
    ]);
    const weekSpending = weekExpenses
      .filter((e) => e.amount != null && e.kind !== "entrata" && new Date(e.createdAt) >= weekAgo)
      .reduce((sum, e) => sum + e.amount, 0);

    lines.push("");
    lines.push("*📊 La settimana scorsa*");
    lines.push(`• ${tasksClosed.length} task chius${tasksClosed.length === 1 ? "o" : "i"}`);
    lines.push(`• € ${weekSpending.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} di spese`);
    if (streak != null) lines.push(`• striscia abitudini: ${streak} giorn${streak === 1 ? "o" : "i"}`);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const briefingUrl = `${appUrl}/?screen=home`;

  const documentsToSend = todayEvents.reduce((n, e) => n + (e.documentsCount || (e.documents || []).length), 0);
  if (prova) {
    return NextResponse.json({ ok: true, prova: true, inviato: false, testo: lines.join("\n"), events: todayEvents.length, tasks: todayTasks.length, overdue: overdueTasks.length, allegati: documentsToSend, esami: esami.map((e) => e.titolo) });
  }
  // Gli esami restano visibili nella scheda Notifiche → Esami, ma senza un secondo push/WhatsApp (sono già nel buongiorno sopra).
  for (const e of esami) {
    await notifica({ tipo: "esame", titolo: e.titolo, testo: e.testo, breve: e.titolo, push: false }).catch(() => {});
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
