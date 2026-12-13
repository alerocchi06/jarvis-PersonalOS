import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { readTasksForList, readWeekReviewRaw, readDailyLog, readProfile, readAppointmentsLight, readUniversitaCalendario } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { getTodayKey, inizioGiorno } from "@/lib/date";
import { isHabitDone } from "@/lib/habits";
import { haFunzione } from "@/lib/app";
import { eventiUniversita, senzaLezioniDoppie } from "@/lib/calendarioUni";
import { riepilogoSera, domaniDi } from "@/lib/riepilogoSera";
import { elencaVoliDaViaggi } from "@/lib/voli";
import { periodForTime } from "@/lib/medicineSchedule";
import { isMedicineActive } from "@/lib/dietPlan";
import { notifica } from "@/lib/notifica";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

export const maxDuration = 30;

// Il riepilogo della sera (4 dic 2026): UN messaggio con com'è andata oggi e cosa c'è domani, al posto di tanti avvisi sparsi.
// Nessuna AI: solo dati già salvati (lib/riepilogoSera.js). Lo chiama il cron di Vercel la sera (vercel.json), protetto da
// CRON_SECRET come gli altri; con ?prova=1 calcola il testo e lo restituisce SENZA mandarlo né salvarlo (mai provarlo senza).
export async function GET(request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET non configurata" }, { status: 500 });
  if (!cronAutorizzato(request)) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  const prova = request.nextUrl.searchParams.get("prova") === "1";
  try {
    const oggi = getTodayKey();
    const domani = domaniDi(oggi);
    const [tasks, raw, log, profile, ical, propri, uni] = await Promise.all([
      readTasksForList(),
      readWeekReviewRaw(inizioGiorno(oggi)),
      readDailyLog(oggi),
      readProfile(),
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
      haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
    ]);
    const habits = profile.habits || [];
    const altri = [...(ical.events || []), ...propri.map((a) => ({ title: a.title, start: a.start, end: a.end }))];
    // le lezioni già presenti da un'altra parte non si contano due volte
    const eventi = [...altri, ...(uni ? senzaLezioniDoppie(eventiUniversita(uni, { da: domani, a: domani, oggi }), altri) : [])];
    const taken = log.medicines || {};
    const medicineMancanti = profile.medicineRemindersEnabled === false
      ? []
      : (profile.dietPlan?.medicines || [])
          .filter((m) => isMedicineActive(m, oggi) && periodForTime(m.time) === "sera" && !taken[m.name])
          .map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name));
    const r = riepilogoSera({
      oggi,
      taskFatti: raw.completedAt.length,
      aperti: tasks.filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo")).length,
      abitudiniFatte: habits.filter((h) => isHabitDone(h, log.habits?.[h.id])).length,
      abitudiniTotali: habits.length,
      eventi,
      esami: uni?.exams || [],
      voli: elencaVoliDaViaggi(profile.trips || []),
      medicineMancanti,
    });
    if (prova) return NextResponse.json({ ok: true, prova: true, inviato: false, ...r });
    await notifica({ tipo: "sera", titolo: r.titolo, testo: r.testo, breve: r.breve });
    await eseguiAutomazioni({ tipo: "programma", fascia: "sera" });
    if (new Date(`${oggi}T12:00:00Z`).getUTCDay() === 0) {
      await eseguiAutomazioni({ tipo: "programma", fascia: "domenica_sera" });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("riepilogo della sera fallito:", error?.message || error);
    return NextResponse.json({ error: "riepilogo non riuscito" }, { status: 500 });
  }
}
