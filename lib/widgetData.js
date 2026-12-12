import { readTasksForList, readProfile, readDailyLog, readAppointmentsLight, readWeekReviewRaw } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { readStreak } from "@/lib/streak";
import { getTodayKey, inizioGiorno } from "@/lib/date";
import { isHabitDone } from "@/lib/habits";
import { GET as sportGET } from "@/app/api/sport/route";
import { GET as f1GET } from "@/app/api/f1/route";

const FASCIA_ORDER = { "in-ritardo": 0, oggi: 1 };

async function safeJson(handler) {
  try {
    return await (await handler()).json();
  } catch {
    return null;
  }
}

// Un solo giro con tutto quello che serve ai widget e al collegamento con le
// app di AI: prossimo impegno, task, numeri di oggi, prossima partita e gara.
export async function buildWidgetData({ money = false } = {}) {
    const today = getTodayKey();
    const [tasks, profile, log, streak, cal, appointments, sport, f1] = await Promise.all([
      readTasksForList(),
      readProfile({ light: true }),
      readDailyLog(today),
      readStreak(),
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
      safeJson(sportGET),
      safeJson(f1GET),
    ]);

    const open = tasks.filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi"));
    const nextTask = open.slice().sort((a, b) => {
      const fa = FASCIA_ORDER[a.fascia] ?? 9;
      const fb = FASCIA_ORDER[b.fascia] ?? 9;
      return fa !== fb ? fa - fb : a.position - b.position;
    })[0];

    const now = Date.now();
    const events = [
      ...(cal.events || []),
      ...appointments.map((a) => ({ title: a.title, start: a.start, end: a.end })),
    ]
      .filter((e) => new Date(e.end || e.start).getTime() >= now)
      .sort((a, b) => a.start.localeCompare(b.start));
    const nextEvent = events[0] || null;

    const habitDefs = profile.habits || [];
    const kcal = (log.meals || []).reduce((s, m) => s + (m.calories || 0), 0);
    const out = {
      name: profile.name,
      streak,
      task: nextTask ? { title: nextTask.title, urgent: nextTask.fascia === "in-ritardo" } : null,
      tasksOpen: open.length,
      event: nextEvent ? { title: nextEvent.title, start: nextEvent.start } : null,
      kcal,
      kcalGoal: profile.calorieGoal || null,
      habitsDone: habitDefs.filter((h) => isHabitDone(h, log.habits?.[h.id])).length,
      habitsTotal: habitDefs.length,
      match: sport?.next
        ? { team: sport.team?.name || null, home: sport.next.home, away: sport.next.away, date: sport.next.date, time: sport.next.time || null }
        : null,
      f1: f1?.next ? { name: f1.next.name, date: f1.next.date, time: f1.next.time || null } : null,
    };
    if (money) {
      const raw = await readWeekReviewRaw(inizioGiorno(today));
      out.spent = Math.round(raw.expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    }
    return out;
}
